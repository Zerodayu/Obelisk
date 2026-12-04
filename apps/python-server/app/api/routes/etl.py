import asyncio
from pathlib import Path
import tempfile
from fastapi import APIRouter, File, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from app.core.config import settings
from app.core.exceptions import OBELISKError
from app.etl.extract.extractor import ExcelExtractor, extract_workbook_with_setup_mappings
from app.etl.transform.transformer import SimpleTransformer
from app.etl.load.loader import DummyLoader
from app.etl.abstracts import run_full_pipeline
from app.etl.template_generator import generate_class_record_template
from app.schemas.class_record import GenerateTemplatePayload
from app.core.logging import logger

router = APIRouter()


@router.post("/extract")
async def etl_extract():
    logger.info("api_etl_extract", message="Extraction endpoint called")
    extractor = ExcelExtractor()
    data = await extractor.extract(source={"placeholder": True})
    return {"status": "ok", "extracted": data}


@router.post("/transform")
async def etl_transform():
    logger.info("api_etl_transform", message="Transform endpoint called")
    transformer = SimpleTransformer()
    transformed = await transformer.transform({"rows": {"Sheet1": [[1, 2]]}})
    return {"status": "ok", "transformed": transformed}


@router.post("/load")
async def etl_load():
    logger.info("api_etl_load", message="Load endpoint called")
    loader = DummyLoader()
    result = await loader.load({"normalized": {"payloads": []}})
    return {"status": "ok", "result": result}


@router.post("/pipeline")
async def etl_pipeline():
    logger.info("api_etl_pipeline", message="Pipeline endpoint called")
    extractor = ExcelExtractor()
    transformer = SimpleTransformer()
    loader = DummyLoader()
    result = await run_full_pipeline(extractor, transformer, loader, source={"placeholder": True})
    return {"status": "ok", "pipeline": result}


@router.post("/auto-preview")
async def etl_auto_preview(file: UploadFile = File(...)) -> dict:
    """
    Synchronous inspection/preview route for zero-typing SETUP sheet automation.
    Accepts an .xlsx workbook and immediately returns `header`, `clo_plo_mapping`,
    `setup_automation_summary`, and computed `attainments` without Redis or
    external API keys.
    """
    logger.info("api_etl_auto_preview", filename=file.filename)
    suffix = Path(file.filename or "workbook.xlsx").suffix or ".xlsx"
    chunk_size = max(1024, settings.UPLOAD_CHUNK_SIZE)
    max_size = max(1, settings.MAX_UPLOAD_SIZE)
    written = 0

    with tempfile.TemporaryDirectory(prefix="obelisk-auto-preview-") as tmp_dir:
        tmp_path = Path(tmp_dir) / f"preview{suffix}"
        try:
            with open(tmp_path, "wb") as out_f:
                while True:
                    chunk = await file.read(chunk_size)
                    if not chunk:
                        break
                    written += len(chunk)
                    if written > max_size:
                        raise ValueError(f"Uploaded file exceeds MAX_UPLOAD_SIZE ({max_size} bytes)")
                    out_f.write(chunk)
        except ValueError as exc:
            logger.warning("auto_preview_rejected", error=str(exc))
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=str(exc),
            )
        finally:
            await file.close()

        try:
            extracted = await extract_workbook_with_setup_mappings(tmp_path)
            transformer = SimpleTransformer()
            attainments = await transformer.transform(extracted)
        except OBELISKError as exc:
            logger.warning(
                "auto_preview_validation_error",
                error_type=exc.__class__.__name__,
                details=exc.to_dict(),
            )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=exc.to_dict(),
            )
        except Exception as exc:
            logger.error("auto_preview_unexpected_error", error=str(exc), exc_info=True)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Auto-preview processing failed: {exc}",
            )

    header, _, clo_plo_mapping = extracted
    section = getattr(extracted, "section", getattr(header, "_section_data", None))
    section_extraction = getattr(extracted, "section_extraction", getattr(header, "_section_extraction", "missing_sheet"))
    setup = getattr(extracted, "setup", getattr(header, "_setup_data", None))
    setup_summary = getattr(extracted, "setup_automation_summary", getattr(header, "_setup_automation_summary", None))
    setup_clos = getattr(extracted, "setup_clos", getattr(header, "_setup_clos", None)) or []
    identity_warnings = getattr(extracted, "identity_warnings", getattr(header, "_identity_warnings", None)) or []

    return {
        "status": "ok",
        "received_records": len(attainments),
        "header": header.model_dump(),
        "section": section.model_dump() if hasattr(section, "model_dump") else section,
        "section_extraction": section_extraction,
        "setup": setup.model_dump() if hasattr(setup, "model_dump") else setup,
        "setup_clos": [c.model_dump() if hasattr(c, "model_dump") else c for c in setup_clos],
        "clo_plo_mapping": clo_plo_mapping,
        "setup_automation_summary": (
            setup_summary.model_dump()
            if hasattr(setup_summary, "model_dump")
            else setup_summary
        ),
        "identity_warnings": [
            w.model_dump() if hasattr(w, "model_dump") else w for w in identity_warnings
        ],
        "attainments": [record.model_dump() for record in attainments],
    }


@router.post("/generate-template")
async def etl_generate_template(payload: GenerateTemplatePayload) -> StreamingResponse:
    """
    Stateless F01-to-Excel template generator.
    Loads the master blank AUN-OBE workbook, injects SETUP metadata and F01 CLOs/PLOs
    in-memory, and streams back the ready-to-use .xlsx file without DB/Redis writes.
    """
    logger.info(
        "api_etl_generate_template",
        course_code=payload.course_code,
        section=payload.section,
        program=payload.program,
        clos_count=len(payload.clos),
    )
    try:
        workbook_bytes, safe_filename = await asyncio.to_thread(
            generate_class_record_template, payload
        )
    except FileNotFoundError as exc:
        logger.error("generate_template_missing_master", error=str(exc))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        )
    except OBELISKError as exc:
        logger.warning(
            "generate_template_validation_error",
            error_type=exc.__class__.__name__,
            details=exc.to_dict(),
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.to_dict(),
        )
    except Exception as exc:
        logger.error("generate_template_unexpected_error", error=str(exc), exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Template generation failed: {exc}",
        )

    return StreamingResponse(
        workbook_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{safe_filename}"'},
    )
