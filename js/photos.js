const MiB = 1024 * 1024;
const maxEdge = 640;
const maxStored = 2 * MiB;
const maxTotal = 24 * MiB;
const storedTypes = ["image/webp","image/png"];

export function validatePhotos(project, photos) {
    if (!(photos instanceof Map)) throw Error("사진 목록 형식을 확인하세요.");
    const ids = new Set(project.collectibles.map(c => c.id));
    let total = 0;
    for (const [id,photo] of photos) {
        if (!ids.has(id) || typeof photo?.show !== "boolean" || Object.keys(photo).length !== 2 ||
            !(photo.blob instanceof Blob) || !storedTypes.includes(photo.blob.type) ||
            !photo.blob.size || photo.blob.size > maxStored) throw Error("수집품 사진 정보를 확인하세요.");
        total += photo.blob.size;
    }
    if (total > maxTotal) throw Error("프로젝트 사진은 변환 후 총 24 MiB까지 저장할 수 있습니다.");
    return photos;
}

// Store raw bytes because some IndexedDB implementations cannot persist Blobs.
export async function photoRecords(project, photos) {
    validatePhotos(project,photos);
    const records = await Promise.all(Array.from(photos,async ([id,{blob,show}]) =>
        [id,{type:blob.type,data:await blob.arrayBuffer(),show}]));
    return new Map(records);
}

export function readPhotoRecords(project, records) {
    if (!(records instanceof Map)) throw Error("사진 목록 형식을 확인하세요.");
    const ids = new Set(project.collectibles.map(c=>c.id));
    const photos = new Map();
    let total = 0;
    for (const [id,record] of records) {
        if (!ids.has(id) || !record || Object.keys(record).length !== 3 ||
            typeof record.show !== "boolean" || !storedTypes.includes(record.type) ||
            !(record.data instanceof ArrayBuffer) || !record.data.byteLength ||
            record.data.byteLength > maxStored) throw Error("수집품 사진 정보를 확인하세요.");
        total += record.data.byteLength;
        if (total > maxTotal) throw Error("프로젝트 사진은 변환 후 총 24 MiB까지 저장할 수 있습니다.");
        photos.set(id,{blob:new Blob([record.data],{type:record.type}),show:record.show});
    }
    return photos;
}

// Read dimensions before decoding. Never treat pixel counts as physical measurements.
function pixelSize(bytes,type) {
    const data = new DataView(bytes);
    const tag = offset => data.getUint32(offset);
    if (type === "image/png" && tag(0) === 0x89504e47 && tag(4) === 0x0d0a1a0a && tag(12) === 0x49484452)
        return [tag(16),tag(20)];
    if (type === "image/webp" && tag(0) === 0x52494646 && tag(8) === 0x57454250) {
        const bits = i => data.getUint32(i,true);
        switch (tag(12)) {
            case 0x56503858: // VP8X
                return [1+(bits(24)&0xffffff),1+(bits(27)&0xffffff)];
            case 0x5650384c: // VP8L
                return [1+(bits(21)&0x3fff),1+((bits(21)>>>14)&0x3fff)];
            case 0x56503820: // VP8
                return [data.getUint16(26,true)&0x3fff,data.getUint16(28,true)&0x3fff];
        }
    }
    if (type === "image/jpeg" && data.getUint16(0) === 0xffd8) {
        let i = 2;
        while (i < bytes.byteLength && data.getUint8(i++) === 0xff) {
            while (data.getUint8(i) === 0xff) i++;
            const marker = data.getUint8(i++);
            if ([0xc0,0xc1,0xc2].includes(marker)) return [data.getUint16(i+5),data.getUint16(i+3)];
            const length = data.getUint16(i);
            if (length < 2 || marker === 0xda) break;
            i += length;
        }
    }
    return [];
}

export async function preparePhoto(file, restoring = false) {
    if (!file.size || file.size > (restoring ? maxStored : 10*MiB))
        throw Error("사진 파일 크기를 확인하세요. 원본은 10 MiB까지 가능합니다.");
    const invalid = "읽을 수 없는 사진입니다. PNG, WebP 또는 JPEG 파일을 선택하세요.";
    let w,h;
    try { [w,h] = pixelSize(await file.arrayBuffer(),file.type); }
    catch { throw Error(invalid); }
    if (!w || !h || (restoring && !storedTypes.includes(file.type))) throw Error(invalid);
    const limit = restoring ? maxEdge : 8192;
    if (Math.max(w,h) > limit || w*h > 24000000)
        throw Error("사진 해상도가 너무 큽니다. 원본은 한 변 8192px, 총 2400만 화소까지 가능합니다.");
    let image;
    try { image = await createImageBitmap(file); }
    catch { throw Error(invalid); }
    try {
        if (Math.max(image.width,image.height) > limit || image.width*image.height !== w*h) throw Error(invalid);
        if (restoring) return file; // Avoid quality loss on repeated JSON round trips.
        const canvas = document.createElement("canvas");
        const scale = Math.min(1,maxEdge/Math.max(image.width,image.height));
        canvas.width = Math.max(1,Math.round(image.width*scale));
        canvas.height = Math.max(1,Math.round(image.height*scale));
        canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
        // Re-encoding removes source metadata and preserves the alpha channel.
        const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/webp",0.9));
        if (!blob || blob.size > maxStored) throw Error("사진을 변환할 수 없습니다.");
        return blob;
    } finally {
        image.close();
    }
}

export async function exportPhotos(photos) {
    const rows = [];
    for (const [id,{blob,show}] of photos) {
        const data = await new Promise((resolve,reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(Error("사진을 백업할 수 없습니다."));
            reader.readAsDataURL(blob);
        });
        rows.push({id,show,data});
    }
    return rows;
}

export async function importPhotos(project, rows) {
    const invalid = "사진 백업 형식을 확인하세요.";
    if (!Array.isArray(rows) || !rows.length || rows.length > project.collectibles.length) throw Error(invalid);
    const photos = new Map();
    for (const row of rows) {
        if (typeof row?.data !== "string" || row.data.length > 3*MiB || Object.keys(row).length !== 3 ||
            photos.has(row.id) || !/^data:image\/(webp|png);base64,/.test(row.data)) throw Error(invalid);
        const type = row.data.slice(5,row.data.indexOf(";"));
        let raw;
        try { raw = atob(row.data.slice(row.data.indexOf(",")+1)); }
        catch { throw Error(invalid); }
        const blob = new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))],{type});
        photos.set(row.id,{show:row.show,blob});
    }
    validatePhotos(project,photos);
    for (const {blob} of photos.values()) await preparePhoto(blob,true);
    return photos;
}
