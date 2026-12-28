"""Remove Pillow's optional ImageMath extension in the release image and CI venv."""
import importlib
import importlib.util
import sys
from datetime import date
from pathlib import Path

import PIL


def main() -> None:
    if PIL.__version__ != "13.0.0":
        raise RuntimeError("Recheck CVE-2026-137940 for the new Pillow release")
    if sys.prefix == sys.base_prefix and not (
        Path.cwd() == Path("/app") and Path("/app/requirements.lock").is_file()
    ):
        raise RuntimeError("Only run in an isolated release build")
    if "--ci" in sys.argv and date.today() > date(2027, 1, 11):
        raise RuntimeError("Review Pillow upstream fix before the next release")

    spec = importlib.util.find_spec("PIL._imagingmath")
    if not spec or not spec.origin:
        raise RuntimeError("Unexpected Pillow extension layout")
    binary = Path(spec.origin).resolve()
    package = Path(PIL.__file__).resolve().parent
    if (
        not package.is_relative_to(Path(sys.prefix).resolve())
        or binary.parent != package
        or binary.name.split(".")[0] != "_imagingmath"
        or binary.suffix not in {".so", ".pyd"}
    ):
        raise RuntimeError("Unexpected Pillow extension location")
    binary.unlink()
    importlib.invalidate_caches()
    if importlib.util.find_spec("PIL._imagingmath") is not None:
        raise RuntimeError("ImageMath extension still present")
    print("Pillow 13.0.0: excluded unused ImageMath binary (CVE-2026-137940)")


if __name__ == "__main__":
    main()
