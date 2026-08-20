import sys
import contextvars
from loguru import logger

# Context variable to track request ID across async tasks
request_id_ctx: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="")


def correlation_id_filter(record: dict) -> bool:
    req_id = request_id_ctx.get()
    record["extra"]["request_id"] = req_id if req_id else "system"
    return True


def setup_logger():
    logger.remove()
    log_format = (
        "<green>{time:YYYY-MM-DD HH:mm:ss.SSS}</green> | "
        "<level>{level: <8}</level> | "
        "<cyan>{name}</cyan>:<cyan>{function}</cyan>:<cyan>{line}</cyan> | "
        "<yellow>[req:{extra[request_id]}]</yellow> - "
        "<level>{message}</level>"
    )
    logger.add(
        sys.stdout,
        format=log_format,
        level="INFO",
        filter=correlation_id_filter,
        colorize=True,
    )
    return logger


# Initialize logger
setup_logger()
