import { constants, inflateSync } from "node:zlib";

/** 壓縮資料切成一段一段，每段開頭有 4 bytes 寫這段多長，最長 64KB。 */
const MAX_CHUNK = 0x10000;

/** 遊戲寫完最後一筆資料後固定留下的結尾。沒有這個就代表檔案不完整。 */
const STREAM_END = Buffer.from([0x00, 0x00, 0xff, 0xff, 0x01]);

/** 正常存檔解開約十幾 MB，超過這個就是壞檔，不要繼續吃記憶體。 */
const MAX_SIZE = 256 * 1024 * 1024;

/** 遊戲狀態的最後一筆。結尾沒有它，就是中途壞掉、只解開一部分。 */
const LAST_ENTRY = "CONTEXT_ACHIEVEMENTS";

/** 把 .Civ7Save 的內容解壓縮，回傳遊戲狀態的原始資料。 */
export function inflateSave(save: Buffer): Buffer {
  if (save.toString("latin1", 0, 4) !== "CIV7") {
    throw new Error("不是文明七存檔（開頭不是 CIV7）");
  }

  const chunks: Buffer[] = [];
  let pos = findFirstChunk(save);
  while (pos + 4 <= save.length) {
    const length = save.readUInt32LE(pos);
    const end = pos + 4 + length;
    if (length === 0 || length > MAX_CHUNK || end > save.length) break;
    chunks.push(save.subarray(pos + 4, end));
    pos = end;
  }

  const compressed = Buffer.concat(chunks);
  if (!compressed.subarray(-STREAM_END.length).equals(STREAM_END)) {
    throw new Error("存檔不完整，可能遊戲還在寫入");
  }
  // 遊戲沒有寫 zlib 的檢查碼，所以要用 Z_SYNC_FLUSH，不然會被當成檔案缺尾巴
  const body = inflateSync(compressed, { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: MAX_SIZE });
  if (!body.toString("latin1", body.length - 64).includes(LAST_ENTRY)) {
    throw new Error("解壓縮後少了結尾，存檔壞了或遊戲改了格式");
  }
  return body;
}

/** 壓縮資料的起點：長度 64KB，後面接著 zlib 開頭（78 9c）。 */
function findFirstChunk(save: Buffer): number {
  const marker = Buffer.from([0x00, 0x00, 0x01, 0x00, 0x78, 0x9c]);
  const pos = save.indexOf(marker);
  if (pos === -1) throw new Error("找不到壓縮資料，遊戲可能改了存檔格式");
  return pos;
}
