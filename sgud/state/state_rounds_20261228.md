# 狀態:歷輪驗證紀錄(2026-12-28 自`state.md`搬出)

本檔為`sgud/state/state.md`搬出之歷輪紀錄,逐字保留,反映當時狀態而非現況;只在需要某輪細節時查.現況一律以`state.md`為準.

## 版本與驗證(1.0.91~1.0.113 期間)

- `package.json` version:1.0.91(本輪未改版、未發布;發布由主控進行);`w-component-vue` 相依 `^2.5.100`(該版起含共用模組 `src/js/isPropUnchanged.mjs`,2.5.99 無)
- 驗證於:Highcharts 11.4.8(`node_modules/highcharts`)、Vue 2.7.16、Chromium 1243(playwright,w-package-tools-e2e 1.0.14)
- 最近驗證(2026-11-01 hc33fix 修正輪):`npm test` 134 passing(src 編譯與 dist 各多次皆全綠,無間歇失敗);修前紅(HEAD 之 src)79 failing;變異1(恆`chart.update`)78 failing、變異2(不捕捉 ResizeObserver)4 failing
- `./dist` 已於本輪依`toolg/gDistRollupComps.mjs`重建(含`updateMode`)
- 最近驗證(2026-11-05 hc309 e2e埠自動換埠導入輪):`npm test`(`quiet-run --lock`,凍結碼)**156 passing／0 failing／0 pending**(134既有＋`unit-e2ePortReserve`22案);無占用時五流程皆印`[e2e-port] 埠 [830x](基準埠)`;真實占用者情境(雙棧/`127.0.0.1`/`0.0.0.0`/`::`占用者,單埠與五埠全占,整套)全綠且整組換至84xx、占用者PID存活且仍回應、被測碼打到0次、占用者127.0.0.1客戶端未被遮蔽;基準埠與位移埠產圖12/12位元組全同;與w-maplibregl-vue之e2e同時跑兩者皆綠(無共用埠);變異13/13擊殺。`test/pics`不存在(本套件不建像素標準圖),無任何標準圖變動;產品碼0改動

- 最近驗證(2026-12-13 hcv1141 `isPropUnchanged` 改用 w-component-vue 共用模組):`npm test`(`quiet-run --lock`)**154 passing／0 failing／0 pending**(HEAD 之 156 案 −3〔搬至 w-component-vue 之單元案〕+1〔新接線案〕);`test/pics`、`./testPending`、`test/_tmp` 皆不存在(本套件不建像素標準圖),無標準圖變動;接線變異:watcher 判斷恆 true → 11 failing(含新案),判斷拿掉(恆 false)→ 1 failing(僅既有「內容相同之新物件」案)

## 已失效或已完成之缺口與待辦

- 版本號與發布:未改版(`package.json` version 1.0.29),由主控發布;破壞性變更紀錄:預設由就地更新改回重建(1.0.23~1.0.29 之行為承諾「保留圖例顯隱、縮放等使用者狀態」作廢,需要者改給`updateMode="update"`),取用`$refs.xxx.chart`者須每次取最新(重建會更換圖表實例)
- 使用端使用端需重建 dist 並重跑其 e2e 以確認 12 案回到標準圖(未在使用端實測;本套件以 w-geo-vue 型設定 8 場景證明)
- `package.json`新增 devDependency `w-package-tools-e2e ^1.0.14`(供真瀏覽器 e2e;npm install 順帶使`package-lock.json`大幅增加,並使`package.json`末尾多一換行)
