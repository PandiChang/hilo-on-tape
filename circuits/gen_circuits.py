#!/usr/bin/env python3
"""Generate the three TapeOut NAND netlists HiLo on Tape needs.

Every circuit is built from NAND gates only, the way TapeOut wants it.
A gate is a pair of operands; an operand is an input name, "const0",
"const1", or "g<k>" (the output of gate k). Running this file writes
the netlists to JSON and then simulates every one of them against a
plain-Python reference, exhaustively where the input space allows it.
"""

import json
import os

OUT_DIR = os.path.dirname(os.path.abspath(__file__))


class Builder:
    def __init__(self, name, inputs, blurb):
        self.name = name
        self.inputs = inputs
        self.blurb = blurb
        self.gates = []

    def nand(self, a, b):
        self.gates.append([a, b])
        return "g%d" % (len(self.gates) - 1)

    def inv(self, a):
        return self.nand(a, a)

    def and_(self, a, b):
        return self.inv(self.nand(a, b))

    def or_(self, a, b):
        return self.nand(self.inv(a), self.inv(b))

    def xor(self, a, b):
        t = self.nand(a, b)
        return self.nand(self.nand(a, t), self.nand(b, t))

    def xnor(self, a, b):
        return self.inv(self.xor(a, b))

    def save(self, outputs):
        doc = {
            "name": self.name,
            "description": self.blurb,
            "inputs": self.inputs,
            "outputs": outputs,
            "gate": "NAND",
            "gates": self.gates,
        }
        path = os.path.join(OUT_DIR, self.name + ".json")
        with open(path, "w") as f:
            json.dump(doc, f, indent=2)
        print("wrote %-16s %3d gates -> %s" % (self.name, len(self.gates), path))
        return doc


def hilo_win():
    """win = 1 when the player's side matches the drawn number.

    Inputs d0..d3 are the drawn number 0-15, LSB first; choice is 1 for
    "over". A 4-bit number is >= 8 exactly when its top bit d3 is set,
    so the whole decision is XNOR(choice, d3). Four gates of real work,
    no Solidity if-statement anywhere near the outcome.
    """
    b = Builder(
        "hilo_win",
        ["d0", "d1", "d2", "d3", "choice"],
        "1 when (choice=over and drawn>=8) or (choice=under and drawn<8)",
    )
    win = b.xnor("choice", "d3")
    return b.save([win])


def lucky_seven():
    """jackpot = 1 when the drawn number is exactly 7 (0b0111)."""
    b = Builder(
        "lucky_seven",
        ["d0", "d1", "d2", "d3"],
        "1 when drawn == 7",
    )
    hit = b.and_(b.and_("d0", "d1"), b.and_("d2", b.inv("d3")))
    return b.save([hit])


def stake_cap(limit=500):
    """ok = 1 when a 16-bit stake is <= limit.

    Borrow-chain comparator: x <= K exactly when x - (K+1) borrows out.
    The constant's bits are known at build time, so each stage collapses
    to one or two gates. Output is the final borrow.
    """
    inputs = ["x%d" % i for i in range(16)]
    b = Builder(
        "stake_cap",
        inputs,
        "1 when stake (16-bit, LSB first) <= %d" % limit,
    )
    k = limit + 1
    borrow = "const0"
    for i in range(16):
        xi = "x%d" % i
        if (k >> i) & 1:
            # stage subtracts a 1: borrow_out = (not x) or borrow
            borrow = b.or_(b.inv(xi), borrow)
        else:
            # stage subtracts a 0: borrow_out = (not x) and borrow
            if borrow == "const0":
                borrow = "const0"
            else:
                borrow = b.and_(b.inv(xi), borrow)
    return b.save([borrow])


# --- simulation --------------------------------------------------------

def simulate(doc, values):
    nodes = {"const0": 0, "const1": 1}
    nodes.update(values)
    for i, (a, bb) in enumerate(doc["gates"]):
        nodes["g%d" % i] = 1 - (nodes[a] & nodes[bb])
    return [nodes[o] for o in doc["outputs"]]


def bits_of(value, width):
    return {"x%d" % i: (value >> i) & 1 for i in range(width)}


def check_all():
    win = json.load(open(os.path.join(OUT_DIR, "hilo_win.json")))
    for drawn in range(16):
        for choice in (0, 1):
            vals = {"d%d" % i: (drawn >> i) & 1 for i in range(4)}
            vals["choice"] = choice
            got = simulate(win, vals)[0]
            want = 1 if (choice == 1) == (drawn >= 8) else 0
            assert got == want, (drawn, choice, got, want)
    print("hilo_win: all 32 input combinations OK")

    seven = json.load(open(os.path.join(OUT_DIR, "lucky_seven.json")))
    for drawn in range(16):
        vals = {"d%d" % i: (drawn >> i) & 1 for i in range(4)}
        assert simulate(seven, vals)[0] == (1 if drawn == 7 else 0)
    print("lucky_seven: all 16 input combinations OK")

    cap = json.load(open(os.path.join(OUT_DIR, "stake_cap.json")))
    for x in range(65536):
        got = simulate(cap, bits_of(x, 16))[0]
        assert got == (1 if x <= 500 else 0), x
    print("stake_cap: all 65,536 input combinations OK")


if __name__ == "__main__":
    hilo_win()
    lucky_seven()
    stake_cap()
    check_all()
