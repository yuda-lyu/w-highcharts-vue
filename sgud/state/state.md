# 狀態(現況)

本檔記當前已開發功能之最新狀態:各功能做到哪裡、對應之規則帳本條目與測試檔、已知缺口與待辦、最近一次驗證或發布之版本.只記現況,不寫過程(過程寫入`sgud/exp/experience.md`).規則帳本為藍圖(`sgud/rule/rulebook.md`),兩者比對即知尚未做到者.

## 版本與驗證

- 已發布版:1.0.113;破壞性變更見`README.md`〈Breaking changes〉
- 相依與驗證環境:Highcharts 11.4.8、w-highcharts 1.0.97、w-component-vue 2.5.125、wsemi 1.9.129、Vue 2.7.16;Chromium(headless shell,由w-package-tools-e2e 1.0.103 供給)
- 歷輪驗證紀錄:`sgud/state/state_rounds_20261228.md`(只在需要某輪細節時查)

### hv1739(2026-12-28)外審發現之修正

- 修正:尺寸同步改依執行當下狀態(R07)、建圖/更新/銷毀中途拋錯或組件已銷毀時之資源與偵測狀態(R07)、偵測器只收集觀察本圖容器者(R03)、無效之`options`/`chart`/寬高視為未給(R08)、初始化於無window環境與中途失敗(R09);文件載明內容比較之界限(R01).
- 驗證:`npm test` 190 passing、0 failing、0 pending;改前原始碼上新增案 27 紅;新舊對拍有效輸入 0 差異.
- 主控驗收補修(同日):以真瀏覽器隨機操作(資料、寬高、`reflow`、隱藏、`updateMode`、重掛、無效設定、外部銷毀)與原生 Highcharts 新建之圖逐步比對,找出三處既有缺口並修正——`'update'`模式遇已被自行銷毀之圖不恢復、建圖失敗之半成品留在`Highcharts.charts`、`chart.events.load`拋錯後圖不受組件管理(R07 第3、5、6點).修正後 6 組種子皆無不符;新增程式碼 10 種改壞皆被測試擋下;`npm test` 194 passing、0 failing、0 pending.
- 不建像素標準圖,無標準圖變動;`dist`、`docs`未重建(由發布流程產生).

## 功能現況

| 功能 | 狀態 | 規則 | 測試 | 備註 |
|---|---|---|---|---|
| `WHighchartsVue`、`WHighstockVue` 建圖、`options` 變更更新 | 已做:預設重建(同一設定恆畫出同一張圖);`updateMode:'update'`為就地更新 | R01 | `e2e-update-vs-fresh`(47場景)、`e2e-navigator`、`e2e-geo-like`、`e2e-update-mode` | `src/js/genComponent.mjs` |
| prop `updateMode` | 已做:`'rebuild'`(預設)/`'update'`;非預期值用預設,不報錯 | R02 | `unit-genComponent-updateMode`、`e2e-update-mode` | `src/js/getUpdateMode.mjs`;兩元件皆轉傳 |
| ResizeObserver 捕捉與解除 | 已做:重建前與銷毀時 disconnect;含非同步圖片之圖亦收集;只收集觀察本圖容器者,使用端自建者不受影響 | R03 | `unit-genComponent-updateMode`、`e2e-rebuild-resource` | `src/js/trackResizeObserver.mjs` |
| 容器尺寸同步(v-domresize)、百分比高度、固定寬高、`chart.reflow:false` | 已做:重建後仍成立;是否同步依執行當下狀態判斷(改為不同步、容器已隱藏者不重繪),寬高是否固定與Highcharts採用判準相同 | R04、R07、R08 | `e2e-rebuild-resource`、`unit-genComponent*` | |
| `options` 新舊值判定(內容相同之新物件不更新;同一參照內部異動視為已變更) | 已做:判定函數改用 w-component-vue 共用模組(`w-component-vue/src/js/isPropUnchanged.mjs`),本套件無複本;接線兩側各一案 | R04 | `unit-genComponent-updateMode`(接線2案)、`e2e-rebuild-resource`;函數本身之單元案在 w-component-vue | `src/js/genComponent.mjs`;已知限制:頂層為陣列之值於同一參照時回 true(與共用模組同,維持現狀;`options` 型別為 Object 不受影響) |
| 建圖、更新、銷毀中途失敗 | 已做:失敗後下一次設定變更可重建,只建到一半之圖不留於`Highcharts.charts`;圖已畫出而回呼拋錯者仍由組件管理;舊圖銷毀拋錯或已被自行銷毀者仍建新圖(兩種`updateMode`皆然);拋錯後之偵測狀態與現況一致;使用端於建圖回呼內銷毀組件者不留圖表 | R04、R07 | `e2e-rebuild-resource`、`unit-genComponent-updateMode` | |
| 無效之`options`、`chart` | 已做:視為未給,不拋錯 | R08 | `unit-genComponent`、`e2e-rebuild-resource` | `src/js/cloneOptNoReflow.mjs` |
| Highcharts 初始化 | 已做:無window環境匯入不拋錯並輸出空`<div>`;中途失敗可重試 | R09 | `unit-iniHighcharts` | `src/js/iniHighcharts.mjs` |
| `chart.update`已知狀況與問題之文件 | 已做:兩元件 prop JSDoc、`genComponent.mjs`檔頭、`README.md`〈updateMode〉、`sgud/exp/experience.md` | R05 | `e2e-update-mode`〈已知差異屬實〉組 | |
| e2e測試站port自動換埠(規格`dspec/e2e埠與多套件同跑.md`) | 已做:五流程基準埠8301~8305單一定義於`test/tools/e2ePorts.mjs`;被占用時各流程自動換埠(`reserveE2ePorts` `applyEnv:false`)、綁定被搶走重選、絕不殺占用者、實際埠印出;無下殺站點、無寫死網址埠、無畫面含埠流程 | R06 | `unit-e2ePortReserve`(PR-001~016)、五個`e2e-*` | `createFlow`之`inj`僅供單元測試注入 |

## 已知缺口與待辦

- 界限(刻意不處理):`chart.events.destroy`恆拋錯者,舊圖留在`Highcharts.charts`;使用端於建圖回呼內另建而觀察圖表容器本身之偵測器仍隨圖解除;負數、`Infinity`等寬高照Highcharts原樣處理
- 使用端以本套件預設重建後,其 e2e 是否回到標準圖未在使用端實測(本套件以同型設定 8 場景證明)
- 伺服器端渲染只驗打包產物於無window之Node可匯入、元件輸出空`<div>`,未以伺服器端渲染框架實測瀏覽器端接手
- 「僅資料改變就地更新、其餘重建」之混合模式(第三種`updateMode`)、「重建後還原互動狀態」(方案④)均未做(hc33 調研列為可選,使用者未裁示)
- 未測:容器`display:none`時建圖、Highmaps/Gantt、Highcharts 11.4.8 與 Chromium 1243 以外之組合;`responsive.rules`切換
- 測試機需已安裝 playwright 之 Chromium(同姊妹套件);未安裝時`launchBrowser`會先下載
- 埠(R06)已知缺口:①偵測與綁定之間若有未導入之行程改綁萬用位址(`0.0.0.0`/`::`),Windows 下我方 `127.0.0.1` 綁定不會得 EADDRINUSE,仍會遮蔽該行程(固有時間窗,僅毫秒級;已導入之套件由預約排他涵蓋);②`w-conver-hapi` 測試埠自 8300 起連續配發而與 8301~8305 重疊,該套件未導入且未列測試閘 `portGroups`(待主控評估);③POSIX(Linux CI)路徑未實測(共用套件自述僅有注入測試);④`setup` 與 `teardown` 無互斥——`before` 逾時(>300 秒編譯)後 `setup` 才完成者會留下未關之站與預約(需編譯超過逾時才發生,未重現)
