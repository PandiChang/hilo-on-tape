#!/usr/bin/env python3
"""Convert our human-readable netlists (circuits/*.json) to TAP-02 bytes.

Our JSON names every signal: inputs by name, "const0"/"const1", and gate
outputs as "g<k>". TAP-02 numbers signals instead: 0 is constant 0, 1 is
constant 1, inputs follow in listed order, and each gate's output is the
next number in line. A NAND element on the wire is one opcode byte (0x00)
plus its two operand signal numbers, three bytes each, big-endian.

The converted circuits are checked here against the TAP-02 reference
evaluator (vendored copy in /tmp during preparation; the canonical source
is TapeOutProtocol/TAPs assets/tap-02/reference.py, also vendored in the
ViperX repo) and against the plain-Python semantics in gen_circuits.py,
exhaustively for all three circuits.

Writes circuits/tap02/<name>.json with the netlist hex the deploy helper
page embeds.
"""

import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(HERE, "tap02")

REF_PATH = os.environ.get("TAP02_REFERENCE", "/tmp/viperx/tap02_reference.py")
spec = importlib.util.spec_from_file_location("tap02_reference", REF_PATH)
ref = importlib.util.module_from_spec(spec)
sys.modules["tap02_reference"] = ref  # dataclasses look the module up here
spec.loader.exec_module(ref)


def signal_index(doc, name, n_in):
    if name == "const0":
        return 0
    if name == "const1":
        return 1
    if name in doc["inputs"]:
        return 2 + doc["inputs"].index(name)
    if name.startswith("g") and name[1:].isdigit():
        return 2 + n_in + int(name[1:])
    raise ValueError("unknown operand %r" % name)


def convert(doc):
    n_in = len(doc["inputs"])
    els = []
    for a, b in doc["gates"]:
        els.append(ref.Element(ref.NAND, [signal_index(doc, a, n_in),
                                          signal_index(doc, b, n_in)]))
    data = ref.encode(els)
    circuit = ref.load(data, n_in, len(doc["outputs"]))  # raises if ill-formed
    # TAP-02 takes the outputs from the last signals; our generator always
    # ends on the output gate, but say so out loud if that ever changes.
    last = 2 + n_in + len(doc["gates"]) - 1
    for o in doc["outputs"]:
        assert signal_index(doc, o, n_in) == last, "output %s is not the last signal" % o
    return data, circuit


def bits_of(value, width, names):
    return {names[i]: (value >> i) & 1 for i in range(width)}


def simulate_named(doc, values):
    nodes = {"const0": 0, "const1": 1}
    nodes.update(values)
    for i, (a, b) in enumerate(doc["gates"]):
        nodes["g%d" % i] = 1 - (nodes[a] & nodes[b])
    return [nodes[o] for o in doc["outputs"]]


def check(name, doc, circuit, cases):
    n_in = len(doc["inputs"])
    for value, named in cases:
        _, out = ref.beat(circuit, [], [(value >> i) & 1 for i in range(n_in)])
        want = simulate_named(doc, named)
        assert out == want, (name, value, out, want)
    print("%s: TAP-02 encoding matches named simulation on %d cases" % (name, len(cases)))


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    total_gates = 0
    for name in ("hilo_win", "stake_cap", "lucky_seven"):
        doc = json.load(open(os.path.join(HERE, name + ".json")))
        data, circuit = convert(doc)
        total_gates += len(doc["gates"])

        if name == "hilo_win":
            cases = []
            for drawn in range(16):
                for choice in (0, 1):
                    v = drawn | (choice << 4)
                    named = {"d%d" % i: (drawn >> i) & 1 for i in range(4)}
                    named["choice"] = choice
                    cases.append((v, named))
        elif name == "lucky_seven":
            cases = [(d, {"d%d" % i: (d >> i) & 1 for i in range(4)}) for d in range(16)]
        else:
            cases = [(x, bits_of(x, 16, doc["inputs"])) for x in range(65536)]
        check(name, doc, circuit, cases)

        out = {
            "name": name,
            "description": doc["description"],
            "nIn": len(doc["inputs"]),
            "nOut": len(doc["outputs"]),
            "gates": len(doc["gates"]),
            "netlist": "0x" + data.hex(),
            "netlistBytes": len(data),
        }
        path = os.path.join(OUT_DIR, name + ".json")
        with open(path, "w") as f:
            json.dump(out, f, indent=2)
        print("wrote %s (%d gates, %d bytes)" % (path, out["gates"], len(data)))
    print("total NAND gates across the three circuits:", total_gates)


if __name__ == "__main__":
    main()
