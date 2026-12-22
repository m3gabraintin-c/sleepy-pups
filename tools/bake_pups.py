"""Bake the pup sculpts (STL) into models/<pup>.bin for js/pups3d.js.

    pip install trimesh networkx scipy fast-simplification
    python3 tools/bake_pups.py biscuit path/to/biscuit.stl
    python3 tools/bake_pups.py plum path/to/plum.stl

The STL is z-up and facing -y. The output is y-up, facing +z, standing on y = 0 and centred on its body.
Format, little-endian: b'PUP2', part count (u32), then per part (body, then head): vertex count and
index count (u32), positions (i16 x3, units / 4000), normals (i8 x3, / 127), colours (u8 x3, sRGB),
padding to 2, indices (u16), padding to 4. Format tag b'PUP2'.
"""
import struct
import sys

import numpy as np
import trimesh
from scipy.spatial import cKDTree

PALETTE = {
    'blush': '#F7C6D0', 'rose': '#EFA4B5', 'raspberry': '#D9677F', 'cream': '#FFF4E3', 'mint': '#BFE6D3',
    'lemon': '#FBE38E', 'lilac': '#CFC3EA', 'violet': '#B3A2DA', 'pale': '#EFE9FB', 'white': '#FFFFFF', 'pink': '#F5B3C2',
}


def bumps(mesh, iterations=40):
    """How far each vertex stands out from a smoothed copy of the surface."""
    smooth = mesh.copy()
    trimesh.smoothing.filter_laplacian(smooth, lamb=0.6, iterations=iterations)
    return ((mesh.vertices - smooth.vertices) * mesh.vertex_normals).sum(1)


# Each painter gets the triangle centres and returns a colour name per triangle. Later rules paint over earlier ones.
def paint_biscuit(mesh, bump):
    x, y, z = mesh.triangles_center.T
    paint = np.full(len(x), 'blush', dtype=object)
    paint[(z > 0.48) & (y > 1.72) & (y < 2.24)] = 'cream'  # snout
    paint[(z > 0) & ((x / 0.3) ** 2 + ((y - 0.95) / 0.32) ** 2 < 1)] = 'cream'  # tummy
    paint[(z < -0.2) & ((x / 0.26) ** 2 + ((y - 1.0) / 0.24) ** 2 < 1)] = 'rose'  # a patch on the back
    paint[(np.abs(x) > 0.56) & (y > 1.4) & (y < 2.6)] = 'rose'  # ears
    paint[(y < 0.3) | ((np.abs(x) > 0.45) & (y < 0.72) & (y > 0.3)) | ((z < -0.52) & (y < 0.6))] = 'cream'  # feet, paws, tail tip
    paint[(y > 1.36) & (y < 1.5) & (np.abs(x) < 0.5) & (bump > 0.025)] = 'lemon'  # collar
    paint[np.linalg.norm(mesh.triangles_center - [0, 2.05, 0.94], axis=1) < 0.16] = 'raspberry'  # nose
    return paint


def paint_plum(mesh, bump):
    x, y, z = mesh.triangles_center.T
    paint = np.full(len(x), 'lilac', dtype=object)
    ears = ((x < -0.05) & (y > 1.98)) | ((x > 0.74) & (y > 1.72))
    paint[ears] = 'violet'
    paint[(np.abs(x - 0.2) < 0.35) & (y > 2.12) & (np.abs(z) < 0.35) & ~ears] = 'lemon'  # tuft
    paint[(z > 0.3) & (((x - 0.02) / 0.42) ** 2 + ((y - 1.16) / 0.15) ** 2 < 1)] = 'pale'  # muzzle
    paint[np.linalg.norm(mesh.triangles_center - [0.01, 1.17, 0.57], axis=1) < 0.09] = 'raspberry'  # nose
    shirt = (y > 0.55) & (y < 0.97)
    lattice = mesh.triangles_center * 5
    dots = np.linalg.norm(lattice - np.round(lattice), axis=1) < 0.2
    paint[shirt] = np.where(dots & (y < 0.92), 'white', 'mint')[shirt]  # polka-dot pyjama top
    sole = (y < 0.5) & (z > 0.52) & (mesh.face_normals[:, 2] > 0.75)
    paint[sole] = 'pale'
    paint[sole & (bump > 0.012)] = 'pink'  # paw pads
    return paint


def tidy(mesh, paint, rounds=3):
    """Smooth ragged edges between colours: each triangle takes the colour most of its neighbours have."""
    names = sorted(set(paint))
    label = np.array([names.index(n) for n in paint])
    pairs = mesh.face_adjacency
    for _ in range(rounds):
        votes = np.zeros((len(label), len(names)))
        np.add.at(votes, (np.arange(len(label)), label), 1.5)
        np.add.at(votes, (pairs[:, 0], label[pairs[:, 1]]), 1)
        np.add.at(votes, (pairs[:, 1], label[pairs[:, 0]]), 1)
        label = votes.argmax(1)
    return np.array(names, dtype=object)[label]


PUPS = {
    'biscuit': {'height': 2.7, 'neck': 1.55, 'paint': paint_biscuit, 'faces': 30000,
                'snout': (0.3, 0.6)},
    'plum': {'height': 2.5, 'neck': 0.95, 'paint': paint_plum, 'faces': 50000,
             'smooth': [(-0.3, 1.28, 0.5), (0.35, 1.29, 0.5)]},  # raised eyes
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

    # A shorter snout: squash whatever sticks out in front of the face.
    if 'snout' in pup:
        points = mesh.vertices.copy()
        front = (points[:, 1] > pup['neck']) & (points[:, 2] > pup['snout'][0])
        points[front, 2] = pup['snout'][0] + (points[front, 2] - pup['snout'][0]) * pup['snout'][1]
        mesh.vertices = points
    # Smooth sculpted details away where the app draws its own instead.
    for spot in pup.get('smooth', []):
        near = np.linalg.norm(mesh.vertices - spot, axis=1) < 0.16
        neighbours = mesh.vertex_neighbors
        for _ in range(150):
            points = mesh.vertices.copy()
            for i in np.flatnonzero(near):
                points[i] = mesh.vertices[neighbours[i]].mean(0)
            mesh.vertices = points
    # Paint, then split the triangles along each edge between colours and paint again, so edges come out clean.
    base_bump, base = bumps(mesh), cKDTree(mesh.vertices)
    paint_now = lambda m: pup['paint'](m, base_bump[base.query(m.vertices)[1]][m.faces].mean(1))
    for _ in range(2):
        paint = paint_now(mesh)
        edge = paint[mesh.face_adjacency[:, 0]] != paint[mesh.face_adjacency[:, 1]]
        mesh = mesh.subdivide(np.unique(mesh.face_adjacency[edge]))
    paint = tidy(mesh, paint_now(mesh), rounds=1)
    names = sorted(set(paint))
    label = np.array([names.index(n) for n in paint])
    colours = np.array([[int(PALETTE[n][i:i + 2], 16) for i in (1, 3, 5)] for n in names], 'u1')
    normals = mesh.vertex_normals
    head = mesh.triangles_center[:, 1] > pup['neck']
    out = bytearray(b'PUP2') + struct.pack('<I', 2)
    for part in (~head, head):
        # A vertex where two colours meet is split in two so each side keeps a crisp edge; both copies share a normal.
        keys = mesh.faces[part] * len(names) + label[part][:, None]
        used, index = np.unique(keys, return_inverse=True)
        vertex, colour = used // len(names), used % len(names)
        assert len(used) < 65536, 'too many vertices for 16-bit indices'
        out += struct.pack('<II', len(used), keys.size)
        out += np.round(mesh.vertices[vertex] * 4000).astype('<i2').tobytes()
        out += np.round(normals[vertex] * 127).astype('i1').tobytes()
        out += colours[colour].tobytes()
        out += b'\0' * (len(out) % 2)
        out += index.reshape(-1).astype('<u2').tobytes()
        out += b'\0' * (-len(out) % 4)
    with open(f'models/{kind}.bin', 'wb') as file:
        file.write(out)
    print(f'models/{kind}.bin: {len(out) // 1024} KB, {len(mesh.faces)} triangles')


if __name__ == '__main__':
    bake(sys.argv[1], sys.argv[2])
