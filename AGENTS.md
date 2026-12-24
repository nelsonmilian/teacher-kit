# Repo

Before running audit, map, or full-data checks, install the hosted Florida data packs into your profile (`~/.teacher-kit` by default, or `KIT_PROFILE`): `python3 src/kit_data.py install --all`. Hosted FL/EL packs come from `nelsonmilian/teacher-kit-data`; TX, CA, MA, and Marble topics are local-only (`--from PATH`).

Run `python3 tools/check.py` before finishing (without installed packs it runs core/synthetic tests and skips `@pytest.mark.data` tests without downloading; `--release` refuses if hosted packs are missing). Sync bundled skill copies with `python3 tools/sync_skills.py`. Use `--schema` on `src/pack_file.py` and `src/lesson_plan.py` for live schemas.
