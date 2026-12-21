"""Bake the pup sculpts (STL) into models/<pup>.bin for js/pups3d.js.

    pip install trimesh networkx scipy fast-simplification
    python3 tools/bake_pups.py biscuit path/to/biscuit.stl
    python3 tools/bake_pups.py plum path/to/plum.stl

The STL is z-up and facing -y. The output is y-up, facing +z, standing on y = 0 and centred on its body.
Format, little-endian: b'PUP1', part count (u32), then per part (body, then head): vertex count and
index count (u32), positions (i16 x3, units / 4000), colours (u8 x3, sRGB), padding to 2, indices (u16),
padding to 4.
"""
import struct
import sys

import numpy as np
import trimesh

PALETTE = {
    'blush': '#F7C6D0', 'rose': '#EFA4B5', 'cream': '#FFF4E3', 'mint': '#BFE6D3',
    'lilac': '#CFC3EA', 'violet': '#B3A2DA', 'pale': '#EFE9FB',
}
rgb = lambda name: np.array([int(PALETTE[name][i:i + 2], 16) for i in (1, 3, 5)], float)
ramp = lambda t: np.clip(t, 0, 1)[:, None]


def bumps(mesh, iterations=40):
    """How far each vertex stands out from a smoothed copy of the surface."""
    smooth = mesh.copy()
    trimesh.smoothing.filter_laplacian(smooth, lamb=0.6, iterations=iterations)
    return ((mesh.vertices - smooth.vertices) * mesh.vertex_normals).sum(1)


def paint_biscuit(mesh):
    x, y, z = mesh.vertices.T
    colour = np.tile(rgb('blush'), (len(x), 1))
    colour[y < 0.3] = rgb('cream')  # feet
    colour[(np.abs(x) > 0.56) & (y > 1.4) & (y < 2.6)] = rgb('rose')  # ears
    colour[(y > 1.4) & (y < 1.65) & (np.abs(x) < 0.5) & (bumps(mesh) > 0.03)] = rgb('mint')  # collar
    return colour


def paint_plum(mesh):
    x, y, z = mesh.vertices.T
    colour = np.tile(rgb('lilac'), (len(x), 1))
    # The left ear stands up and the right one flops out sideways; fade each into the head.
    ear = np.where(x < 0, (x < -0.05) * (y - 2.02) / 0.12, (y > 1.7) * (x - 0.8) / 0.12)
    colour = colour * (1 - ramp(ear)) + rgb('violet') * ramp(ear)
    colour[(np.abs(x - 0.2) < 0.35) & (y > 2.12) & (np.abs(z) < 0.35) & (ear <= 0)] = rgb('pale')  # tuft
    return colour


PUPS = {
    'biscuit': {'height': 2.7, 'neck': 1.55, 'paint': paint_biscuit, 'faces': 30000},
    'plum': {'height': 2.5, 'neck': 0.95, 'paint': paint_plum, 'faces': 50000},
}


def bake(kind, source):
    pup = PUPS[kind]
    mesh = trimesh.load(source, force='mesh')
    mesh = max(mesh.split(only_watertight=False), key=lambda part: len(part.faces))  # drop stray specks
    if len(mesh.faces) > pup['faces']:
        mesh = mesh.simplify_quadric_decimation(face_count=pup['faces'])
    v = np.c_[mesh.vertices[:, 0], mesh.vertices[:, 2], -mesh.vertices[:, 1]]
    v[:, 1] -= v[:, 1].min()
    v *= pup['height'] / v[:, 1].max()
    body = v[:, 1] < pup['neck']
    v[:, [0, 2]] -= (v[body][:, [0, 2]].min(0) + v[body][:, [0, 2]].max(0)) / 2
    mesh = trimesh.Trimesh(v, mesh.faces, process=True)

    colour = pup['paint'](mesh)
    head = mesh.vertices[mesh.faces].mean(1)[:, 1] > pup['neck']
    out = bytearray(b'PUP1') + struct.pack('<I', 2)
    for faces in (mesh.faces[~head], mesh.faces[head]):
        used, index = np.unique(faces, return_inverse=True)
        assert len(used) < 65536, 'too many vertices for 16-bit indices'
        out += struct.pack('<II', len(used), faces.size)
        out += np.round(mesh.vertices[used] * 4000).astype('<i2').tobytes()
        out += np.clip(np.round(colour[used]), 0, 255).astype('u1').tobytes()
        out += b'\0' * (len(out) % 2)
        out += index.reshape(-1).astype('<u2').tobytes()
        out += b'\0' * (-len(out) % 4)
    with open(f'models/{kind}.bin', 'wb') as file:
        file.write(out)
    print(f'models/{kind}.bin: {len(out) // 1024} KB, {len(mesh.faces)} triangles')


if __name__ == '__main__':
    bake(sys.argv[1], sys.argv[2])
