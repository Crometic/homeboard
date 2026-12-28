import { shrinkImage } from '../shared/image.js';

// 가족 사진은 이 기기의 브라우저 저장소(IndexedDB)에만 둔다. 인터넷으로 보내지 않는다.
const MAX_SIDE = 1600;
const STORE = 'photos';

function request(run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('homeboard-photos', 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { autoIncrement: true });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction(STORE, 'readwrite');
      const result = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => { db.close(); resolve(result.result); };
      transaction.onerror = transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  });
}

// 공간이 모자랄 때 사진이 지워지지 않도록 부탁한다. 들어줄지는 브라우저가 정한다.
export const keepPhotos = () => navigator.storage?.persist?.().catch(() => {});
export const photoKeys = () => request((store) => store.getAllKeys());
export const removePhoto = (key) => request((store) => store.delete(key));

export async function photoUrl(key) {
  const bytes = await request((store) => store.get(key));
  return URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
}

// 읽지 못한 파일은 건너뛰고 실패 개수를 알려 준다.
export async function addPhotos(files) {
  keepPhotos();
  let failed = 0;
  for (const file of files) {
    try {
      const bytes = await (await shrinkImage(file, MAX_SIDE)).arrayBuffer();
      await request((store) => store.add(bytes));
    } catch (error) {
      console.warn('사진 저장 실패', error);
      failed += 1;
    }
  }
  return failed;
}
