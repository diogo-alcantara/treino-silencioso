import os, struct, zlib
os.makedirs("icons", exist_ok=True)

def png(path, size):
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            u = min(x, y, size-1-x, size-1-y)
            bg = (11,18,32)
            if u < size*0.12:
                color = (98,230,167) if u > size*0.105 else bg
            else:
                color = (21,31,48)
            # Dumbbell mark
            nx, ny = x/size, y/size
            if (0.20 <= nx <= 0.31 or 0.69 <= nx <= 0.80) and 0.34 <= ny <= 0.66:
                color = (98,230,167)
            if 0.25 <= nx <= 0.75 and 0.43 <= ny <= 0.57:
                color = (98,230,167)
            row.extend(color)
        rows.append(bytes(row))
    raw = b"".join(rows)
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind+data) & 0xffffffff)
    data = b"\x89PNG\r\n\x1a\n"
    data += chunk(b"IHDR", struct.pack(">2I5B", size, size, 8, 2, 0, 0, 0))
    data += chunk(b"IDAT", zlib.compress(raw, 9))
    data += chunk(b"IEND", b"")
    with open(path, "wb") as f: f.write(data)

png("icons/icon-192.png", 192)
png("icons/icon-512.png", 512)
