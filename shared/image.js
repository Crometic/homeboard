// 사진을 줄여 JPEG로 바꾼다. 촬영 위치 같은 숨은 정보도 이때 빠진다.
export async function shrinkImage(file, maxSide) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', 0.85); });
    if (!blob) throw new Error('사진을 바꾸지 못했습니다.');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
