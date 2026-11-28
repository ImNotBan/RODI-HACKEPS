# UN Regulation No. 30, Annex 4 and section 2.29.1.
# This range starts at index 50, where every published capacity is an integer.
_LOAD_KG = (
    190, 195, 200, 206, 212, 218, 224, 230, 236, 243,
    250, 257, 265, 272, 280, 290, 300, 307, 315, 325,
    335, 345, 355, 365, 375, 387, 400, 412, 425, 437,
    450, 462, 475, 487, 500, 515, 530, 545, 560, 580,
    600, 615, 630, 650, 670, 690, 710, 730, 750, 775,
    800, 825, 850, 875, 900, 925, 950, 975, 1000, 1030,
    1060, 1090, 1120, 1150, 1180, 1215, 1250, 1285, 1320, 1360, 1400,
)
_SPEED_KMH = {
    "L": 120, "M": 130, "N": 140, "P": 150, "Q": 160, "R": 170,
    "S": 180, "T": 190, "U": 200, "H": 210, "V": 240, "W": 270, "Y": 300,
}


def lookup_load_kg(load_index: int) -> int | None:
    """Read the printed index and return its reference capacity to the result builder."""
    offset = load_index - 50
    return _LOAD_KG[offset] if 0 <= offset < len(_LOAD_KG) else None


def lookup_speed_kmh(speed_index: str) -> int | None:
    """Read the speed symbol and return its reference speed to the result builder."""
    return _SPEED_KMH.get(speed_index)
