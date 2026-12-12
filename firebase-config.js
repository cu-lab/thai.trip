/* Firebase 設定（apiKey 等不是密碼，公開沒關係；安全靠 Firestore 規則） */
export const firebaseConfig = {
  apiKey: "AIzaSyDRtwUnhs3YLrBh8fj58x9wSbvQY7vH4vA",
  authDomain: "trip-01-base.firebaseapp.com",
  projectId: "trip-01-base",
  appId: "1:509474503267:web:112b5b02c66d6626d15656"
};
/* 管理者（你）的使用者 UID。畫面只靠它決定要不要顯示審核區，真正的權限由 Firestore 規則裡同一個 UID 決定。 */
export const ownerUid = "ffKQLvzJZ8T8M7dnC6VQF46sPl33";
/* SDK 版本（照 Firebase 給的 gstatic 網址） */
export const sdkVersion = "13.5.0";
export const sdkBase = ""; /* 測試用，平常留空 */
