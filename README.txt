2027 AR年賀状・試作品
====================
iPhone Safari / Android Chrome向けのWebARです。アプリのインストール不要。
MindAR 1.2.5 + A-Frame 1.5.0。インターネット接続・HTTPS・カメラ許可が必要です。
カメラは画像認識処理のために端末内で利用します。映像をサイトのサーバーへ送るコードはありません。
初回はマーカー画像を端末内でコンパイルし、可能ならIndexedDBへ保存します。
事前に「認識データを保存(.mind)」から targets.mind を保存し、index.html と同じ場所に配置すると初回処理が短縮されます。
プレビューはカメラ不要です。

GitHub Pages への公開（GitHub Free／公開リポジトリ）
1. GitHubで新規 Public リポジトリ（例 ar-nenga-2027）を作ります。
2. ZIPを展開し、index.html app.js style.css marker.png glyphs.json をルートにアップロード。
   任意で targets.mind も追加。README.txt は任意。
3. Settings > Pages > Build and deployment > Deploy from a branch。
4. Branch main、folder / (root) を選んで Save。
5. HTTPSの公開先 (例 https://ユーザー名.github.io/ar-nenga-2027/) をスマホで開きます。
   URLは例です。実際にGitHubで表示されたURLを使ってください。
6. サイトの「印刷・QR」で公開先URLを入力し、QR更新→印刷またはQR画像を保存。
7. 年賀状のマーカー全体を別の画面に表示するか印刷。スマホでARを起動し、カメラ許可。
8. 実際に印刷する前に iPhone Safari / Android Chrome の双方で認識・QRを試してください。
   実機未検証の試作品です。LINE等のアプリ内ブラウザよりSafari/Chromeを推奨。
   初回起動は時間がかかる場合があります。通信状況や端末のWebGL対応に依存します。
GitHubの公開リポジトリ・公開サイトへ住所などの個人情報をアップロードしないでください。

マーカーは marker.png の絵柄全体です。QRはリンクを開くためのものです。
マーカーを入れ替える場合、targets.mind を再生成して差し替え、
app.js のキャッシュキーを変更し、端末の以前のキャッシュを無効化してください。
画像を加工・トリミング・QRで覆わないでください。
