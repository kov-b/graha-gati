"""Somebody who installs only the plugin gets the Skill and the command that it calls."""

import json
import subprocess
from pathlib import Path

HERE = Path(__file__).parents[1]
ROOT = HERE.parent


def test_the_marketplace_names_what_is_there():
    listed = {
        p["name"]: ROOT / p["source"]
        for p in json.loads((ROOT / ".claude-plugin/marketplace.json").read_text())["plugins"]
    }
    assert set(listed) == {"exam-auditor", "vedic-charts"}
    for name, folder in listed.items():
        plugin = json.loads((folder / ".claude-plugin/plugin.json").read_text())
        assert plugin["name"] == name
        skills = list((folder / plugin.get("skills", "skills")).glob("*/SKILL.md"))
        assert skills, name
        assert f"/plugin install {name} --marketplace kov-b/graha-gati" in "".join(
            (ROOT / r).read_text() for r in ("README.md", "exam-auditor/README.md")
        )


def test_the_command_of_the_skill_is_on_the_path_of_the_plugin():
    command = HERE / "bin/exam-auditor"
    assert command.stat().st_mode & 0o111
    subprocess.run(["sh", "-n", command], check=True)  # noqa: S603, S607
    assert "exam-auditor desk" in (HERE / "skills/audit-an-exam/SKILL.md").read_text()
