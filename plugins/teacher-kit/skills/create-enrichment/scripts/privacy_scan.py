"""Look through pasted student work for things that could identify the student.

    python3 privacy_scan.py WORK.txt      (or - to read what is piped in)

It finds labelled names, email addresses, phone numbers, student numbers and dates of birth.
It cannot recognise a bare first name, and it cannot read a photo. A person still has to look.
A finding gives the line and the kind of thing found. It never repeats the value itself.
"""
from __future__ import annotations

import re
import sys
from dataclasses import dataclass

I = re.IGNORECASE

# Must be removed before the work is read.
STOP = [
    ("name", re.compile(r"^\s*(?:name|nombre|student|estudiante|alumn[oa])\s*[:\-]\s*[^\W\d_]", I)),
    ("name", re.compile(r"\b(?:my name is|i am called|me llamo|mi nombre es)\b", I)),
    ("email", re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")),
    ("phone", re.compile(r"(?<!\d)(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?!\d)")),
    ("id number", re.compile(r"\b(?:student\s*(?:id|number|no\.?|#)|id\s*(?:number|no\.?|#|:)|matr[ií]cula"
                             r"|n[uú]mero de (?:estudiante|alumn[oa]))", I)),
    ("date of birth", re.compile(r"\b(?:dob|d\.o\.b\.?|date of birth|born on|birthday|fecha de nacimiento"
                                 r"|cumplea[nñ]os)\b", I)),
]
# Often harmless in math work, so the teacher is asked to look and decide.
LOOK = [
    ("teacher or class", re.compile(r"\b(?i:mr|mrs|ms|miss|sr|sra|srta|maestr[oa]|profesora?)\.?\s+[A-Z][a-z]+")),
    ("long number", re.compile(r"(?<![\d,.])\d{7,}(?![\d,.])")),
    ("full date", re.compile(r"\b\d{1,2}/\d{1,2}/\d{4}\b")),
    ("school name", re.compile(r"\b[A-Z][\w'.-]+ (?:Elementary|Middle|Academy|School|K-8)\b")),
]


@dataclass(frozen=True)
class Finding:
    kind: str
    line: int
    stop: bool

    def __str__(self):
        article = "an" if self.kind[0] in "aeiou" else "a"
        return f"line {self.line}: looks like {article} {self.kind}"


def scan(text):
    """Return what was found, at most one finding of each kind on a line."""
    findings = []
    for number, line in enumerate(text.splitlines(), 1):
        stops = list(dict.fromkeys(kind for kind, pattern in STOP if pattern.search(line)))
        findings += [Finding(kind, number, True) for kind in stops]
        if not stops:
            looks = list(dict.fromkeys(kind for kind, pattern in LOOK if pattern.search(line)))
            findings += [Finding(kind, number, False) for kind in looks]
    return findings


def main(arguments):
    if len(arguments) != 1:
        print("usage: python3 privacy_scan.py WORK.txt   (or - to read what is piped in)")
        return 2
    if arguments[0] == "-":
        text = sys.stdin.read()
    else:
        with open(arguments[0], encoding="utf-8") as file:
            text = file.read()
    findings = scan(text)
    for finding in findings:
        print(("REMOVE  " if finding.stop else "LOOK    ") + str(finding))
    if any(finding.stop for finding in findings):
        print("\nStop. Do not analyse this work. Ask the teacher to take out the lines marked REMOVE and paste it again.")
        return 1
    if findings:
        print("\nNothing that must be removed. Ask the teacher to look at the lines marked LOOK before you go on.")
    else:
        print("Nothing found that identifies a student.")
    print("This scan cannot recognise a bare first name. Check by eye.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
