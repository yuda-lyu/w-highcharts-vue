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

## hv1739一段(2026-12-29搬出)

### hv1739(2026-12-28)外審發現之修正

- 修正:尺寸同步改依執行當下狀態(R07)、建圖/更新/銷毀中途拋錯或組件已銷毀時之資源與偵測狀態(R07)、偵測器只收集觀察本圖容器者(R03)、無效之`options`/`chart`/寬高視為未給(R08)、初始化於無window環境與中途失敗(R09);文件載明內容比較之界限(R01).
- 驗證:`npm test` 190 passing、0 failing、0 pending;改前原始碼上新增案 27 紅;新舊對拍有效輸入 0 差異.
- 主控驗收補修(同日):以真瀏覽器隨機操作(資料、寬高、`reflow`、隱藏、`updateMode`、重掛、無效設定、外部銷毀)與原生 Highcharts 新建之圖逐步比對,找出三處既有缺口並修正——`'update'`模式遇已被自行銷毀之圖不恢復、建圖失敗之半成品留在`Highcharts.charts`、`chart.events.load`拋錯後圖不受組件管理(R07 第3、5、6點).修正後 6 組種子皆無不符;新增程式碼 10 種改壞皆被測試擋下;`npm test` 194 passing、0 failing、0 pending.
- 不建像素標準圖,無標準圖變動;`dist`、`docs`未重建(由發布流程產生).

## hv1847一段(2026-12-31搬出)

### hv1847(2026-12-29)外審發現之修正

- 修正:圖表是否可用改以單一判定(R07);`'update'`模式之尺寸資訊依合併後之設定(R07);無可用圖表時內容相同之新設定亦重建(R04);圖片較晚載入時之偵測器收集與釋放(R03);非物件設定之單一判定(R08);兩份本套件共用同一Highcharts只初始化一次(R09).補`options`型別警告之測試(R08).
- 驗證:`npm test` 215 passing、0 failing、0 pending;新增案於改前原始碼上單元12紅、真瀏覽器5紅;逐項單獨改回皆轉紅;新舊對拍有效輸入0差異.
- 不建像素標準圖,無標準圖變動;`dist`、`docs`未重建(由發布流程產生).
