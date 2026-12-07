"""Database module for RAJSAARTHI AI."""


def get_chroma_client():
    from app.db.chroma import get_chroma_client as _get

    return _get()


__all__ = ["get_chroma_client"]
