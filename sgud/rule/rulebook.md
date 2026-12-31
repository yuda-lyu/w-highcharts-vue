# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## 規則總表

| 規則 | 一句話 | 狀態 | 對應測試 |
|---|---|---|---|
| R01 | 同一份設定之圖等同新建(預設`updateMode:'rebuild'`) | 已做 | `e2e-update-vs-fresh`、`e2e-geo-like`、`e2e-navigator` |
| R02 | `updateMode`非預期值依K3視為未給、用預設`'rebuild'` | 已做 | `unit-genComponent-updateMode`、`e2e-update-mode` |
| R03 | 重建不累積ResizeObserver與Chart殼物件,銷毀組件即解除 | 已做 | `unit-genComponent-updateMode`、`e2e-rebuild-resource` |
| R04 | 重建不改變外觀與尺寸行為(v-domresize、百分比高度、固定寬度、reflow、w-component-vue之isPropUnchanged) | 已做 | `e2e-rebuild-resource`、`unit-genComponent`、`unit-genComponent-updateMode` |
| R05 | `chart.update`之已知狀況與問題寫入註解與文件,且文件主張於已裝Highcharts版本屬實 | 已做 | `e2e-update-mode`(〈已知差異屬實〉組) |
| R06 | e2e測試站基準port被占用時自動換埠、絕不殺占用者、不遮蔽占用者(規格`dspec/e2e埠與多套件同跑.md`E1~E6) | 已做 | `unit-e2ePortReserve`(PR-001~016)、五個`e2e-*` |
| R07 | 尺寸同步是否執行依當下狀態判斷;建圖、更新、銷毀中途拋錯或組件已銷毀時,資源與偵測狀態仍與現況一致 | 已做 | `unit-genComponent-updateMode`、`e2e-rebuild-resource` |
| R08 | 無效之`options`、`chart`、寬高視為未給(單一判定`getChartOpt`),寬高是否固定與Highcharts之採用判準相同 | 已做 | `unit-genComponent`、`e2e-rebuild-resource` |
| R09 | Highcharts初始化:無window環境不拋錯,中途失敗可重試,同一Highcharts只初始化一次(含兩份本套件並存) | 已做 | `unit-iniHighcharts` |

## R01 同一份設定之圖等同新建(預設重建)

**規則**:元件由設定A建圖後,父層將`options`改為設定B(內容不同之新物件),預設(`updateMode`未給或為`'rebuild'`)須銷毀舊圖並以`cloneOptNoReflow(B)`新建,結果與直接以B新建者相同(不變式INV-1);只有`updateMode:'update'`(opt-in)才走`chart.update`,且該模式不保證等同新建.內容相同之新物件(w-component-vue之`isPropUnchanged`,見R04)兩模式皆不更新(目前無可用圖表者除外,見R04);其內容比較為lodash之`isEqual`,故函數依參照比較(寫於模板內之函數每次重繪皆視為變更)、顯式`undefined`之鍵與省略該鍵視為不同,屬刻意界限(不改比對規則),須載明於README〈updateMode〉與兩元件`options`之prop說明.

**why**:`chart.update`為合併而非取代,且Highcharts自身之update與new不等價(新建首算刻度用縮減軸長,1b),任何選項層補丁都無法保證等同(hc33調研:方案②原型仍有11/47場景可見差異);1.0.23~1.0.29預設就地更新致下游e2e標準圖與規格(同設定同圖)失效(Gitea #33).已知差異全文見`src/js/genComponent.mjs`〈chart.update之已知狀況與問題〉與`sgud/exp/experience.md`.

**盤點指令**(站點全集:`chart.update(`在`src/`僅一處,即`updateMode`為`'update'`之分支):
- `Grep "chart\.update\(" src/` → 預期僅`src/js/genComponent.mjs`之`'update'`分支1處(判準:已套=預設走重建;刻意不套=`'update'`分支)
- `Grep "ctor\(" src/js/genComponent.mjs` → 預期僅`createChart`1處(建圖唯一出口,初建與重建共用)

**測試**(語意快照逐項相同+像素差≤8px+格線在圖框之下):
- `test/e2e-update-vs-fresh.test.mjs`:47場景(Highcharts 31、Highstock 16;point1軸範圍與刻度、point2 Highstock強制選項、point3格線與圖框順序)各一案,外加建議檔〈驗證建議〉1~3之明確斷言
- `test/e2e-navigator.test.mjs`:Highstock真滑鼠拖導覽列把手/滾輪縮放,起點不被捨入,與新建逐毫秒相同
- `test/e2e-geo-like.test.mjs`:w-geo-vue型設定(FS圖max為3換無max之圖、寬高滑桿等)8場景+2項明確斷言

## R02 updateMode之值檢測(跨套件規格K3)

**規則**:`updateMode`為opt性質之prop,`'update'`以外之任何輸入(未給、null、空字串、非字串、未知字串、大小寫不同、前後空白)皆視為未給、改用預設`'rebuild'`,不報錯、不使Vue對型別報警(prop不宣告`type`);檢測函數為`src/js/getUpdateMode.mjs`(嚴格全等'update').
**依據**:跨套件規格〈輸入參數之檢測機制〉K2、K3;K3之`opt.debug`警告僅適用具opt之函數,Vue prop不適用,故不輸出警告.
**盤點指令**:`Grep "updateMode" src/` → 預期:`getUpdateMode.mjs`、`genComponent.mjs`(prop與watcher)、兩個`.vue`(prop與轉傳)
**測試**:`test/unit-genComponent-updateMode.test.mjs`(19值全數回`'rebuild'`、prop不宣告type)、`test/e2e-update-mode.test.mjs`(未給與9種非預期值皆重建:互動狀態重置)

## R03 ResizeObserver捕捉與解除

**規則**:Highcharts每建一圖於onload無條件`new ResizeObserver`且不解除(`highstock.src.js:36551-36559`、`:37262`),本元件以`src/js/trackResizeObserver.mjs`於建圖期間暫時包裝`ResizeObserver.prototype.observe`,只收集觀察本圖容器(`vm.$el`)之實例,於下次重建前與組件銷毀時`disconnect()`;不替換`window.ResizeObserver`本身,使用端於建圖期間之回呼(如`chart.events.load`)內另建而觀察其他元素之偵測器不得收集(界限:觀察圖表容器本身者無從與Highcharts所建者區分,仍隨圖解除);建構函數結束時`chart.hasLoaded`尚未為true者(含非同步載入圖片,以及`chart.events.load`、`render`拋錯使載入中斷而其後有圖片載入完成者;建構函數拋錯但圖仍由組件管理者亦同),於圖實例包裝`setReflow`使其後建立之偵測器同樣被收集;包裝於執行當下查該圖是否仍為組件之現行圖表,已釋放或已換新者不建立偵測器(正常銷毀後Highcharts不再呼叫;`chart.events.destroy`拋錯者仍留在`Highcharts.charts`,圖片到達後仍會呼叫);包裝須先於建圖結束時之釋放(建圖期間組件已銷毀者):釋放拋錯即離開該段,其後之敘述不會執行;重建先disconnect再destroy.
**盤點指令**:`Grep "ResizeObserver" src/` → 預期僅`trackResizeObserver.mjs`(包裝)與`genComponent.mjs`(收集/解除);`Grep "trackResizeObserver\(" src/js/genComponent.mjs` → 2處(建構函數、`setReflow`包裝)
**測試**:`test/unit-genComponent-updateMode.test.mjs`(假ResizeObserver:只收集觀察容器者、引數與回傳值原樣轉交、巢狀、還原、拋錯還原、重建N次存活1個、非同步載入、圖片到達前已釋放或已換新、建圖期間組件已銷毀而圖表銷毀拋錯與否、回呼拋錯後才載入完成)、`test/e2e-rebuild-resource.test.mjs`(真瀏覽器:重建30次後存活ResizeObserver數與存活`Highcharts.Chart`物件數不增長,含Highstock與含圖片之圖;銷毀後與掛載前相同;使用端於load內另建之偵測器於重建與銷毀後仍有效;圖片以扣住回應再放行造出較晚到達:舊圖已釋放而`events.destroy`拋錯、`load`/`render`拋錯後再次載入)

## R04 重建不改變外觀與尺寸行為

**規則**:重建後`chartInfo`依新設定重算、`resizeOpt`以新`refreshKey`更換(`v-domresize`重新比較),容器尺寸同步、百分比高度、固定寬高、`chart.reflow:false`不同步、自動高度容器於圖已捲出可視區時重建不使捲動位置與容器高度改變;建圖拋錯後`vm.chart`為null、舊圖已釋放,其後設定變更可重建恢復(`isLive`旗標取代原`!vo.chart`判斷,銷毀後仍不處理).
**prop新舊值判定(`isPropUnchanged`)**:`options`之deep watcher以w-component-vue之共用深層模組判定新舊值是否視為未變更(`genComponent.mjs`以`w-component-vue/src/js/isPropUnchanged.mjs`匯入,與`domResize`同一慣例;本套件不另存複本):內容相同之新物件(模板物件字面值每次重繪皆為新物件)不更新也不重建,惟目前無可用圖表者(建圖失敗,或已被使用端自行銷毀)不略過而一律重建,使以相同內容重試者得以恢復;同一參照之物件(deep watcher偵測到內部異動,如push資料點)視為已變更,依`updateMode`重建或就地更新,且以異動後之內容為準.函數本身之單元案(內容相同/同一參照/內容不同等)在w-component-vue之`test/unit-isPropUnchanged.test.mjs`,本套件只守接線:watcher判斷之兩側各一案(見下〈測試〉).已知限制(與共用模組同,維持現狀):頂層為陣列之值於同一參照時回true;`options`prop型別為Object,不受影響.
**盤點指令**(站點全集與判準:已套=各1處):
- `Grep "isPropUnchanged" src/` → 預期僅`src/js/genComponent.mjs`之匯入(來源為`w-component-vue/src/js/isPropUnchanged.mjs`)與watcher呼叫各1處;`src/js/`下不得有本地`isPropUnchanged.mjs`、不得有`./isPropUnchanged.mjs`相對匯入
- `Grep "isPropUnchanged" test/` → 預期僅`unit-genComponent-updateMode.test.mjs`(接線案之標題/註解),無對複本之匯入
**測試**:`test/e2e-rebuild-resource.test.mjs`(尺寸同步、60%高度、固定寬度、reflow、捲動、建圖失敗恢復)、`test/unit-genComponent-updateMode.test.mjs`(resizeOpt、chartInfo、sizeFrame取消、isLive、失敗恢復;**isPropUnchanged接線2案**:①內容相同之新物件不更新也不重建,預設/`'rebuild'`/`'update'`皆然;②同一參照之物件內部異動(push資料點)視為已變更,預設與`'rebuild'`重建、`'update'`就地更新,皆以異動後之內容為準;另一案:無可用圖表時內容相同之新物件亦重建,恢復後照常略過)、`test/unit-genComponent.test.mjs`(輔助函數)

## R05 `chart.update`已知狀況寫入文件且屬實

**規則**:`chart.update`之已知差異(被省略之鍵沿用舊值、刻度間隔不同、`Axis.keepProps`殘留、Highstock強制選項失效、navigator開關異常、格線蓋圖框、互動狀態保留範圍)須同時寫在:①兩元件`updateMode`/`options`之prop JSDoc(每條附後果)②`src/js/genComponent.mjs`檔頭〈chart.update之已知狀況與問題〉(附Highcharts 11.4.8之`file:line`)③`README.md`〈updateMode〉一節④`sgud/exp/experience.md`;升Highcharts版本後須重跑〈已知差異屬實〉組,某案變綠表示Highcharts已修正該差異,須回頭修改上列文件.
**盤點指令**:`Grep "已知差異|已知狀況" src/ README.md`;`Grep "updateMode" README.md src/components`
**測試**:`test/e2e-update-mode.test.mjs`之〈updateMode為'update'時文件所列已知差異於Highcharts 11.4.8屬實〉組(差異(1)(2)(4)(5)(6)各一案;(3)(7)由保留縮放/導覽列/圖例/點選取案覆蓋)

## R06 e2e測試站port自動換埠(2026-11-05 hc309;跨套件規格〈e2e埠與多套件同跑〉E1~E8、§5)

**規則**:
1. **E1 基準埠單一定義**:五個流程之基準port只定義於`test/tools/e2ePorts.mjs`之`FLOW_PORTS`(≥8000、固定、不隨機;值同下方〈e2e映射〉);`e2e-setup.mjs`自其匯入,不另有字面。沒有占用時即基準埠(位移0),行為與導入前相同。
2. **E2/E3 被占用自動換埠**:每個流程於`createFlow().setup()`(編譯後、綁定前)以`reserveBasePort(base)`(`reserveE2ePorts([base], { applyEnv:false })`)取**獨立保留**;本專案每流程一個行程內靜態站、彼此無依賴,故不共用位移、也不寫`E2E_PORT_OFFSET`/`E2E_PORT_HOLD`;origin(`createFlow().origin`為getter)一律由實際埠衍生。
3. **E4 不殺占用者、不遮蔽占用者**:本專案**無任何依埠、依名稱、依命令列下殺之站點**(靜態站與mocha同行程,無逐檔runner,無`taskkill`/`process.kill`/`.kill(`/`wmic`/`netstat`/`killPortListeners`);共用函式之「殘留預約下殺」只在預約檔記有已確認身分之行程時才動作,本專案從不呼叫`noteOwn`,預約檔`known`恆為`[]`。**不遮蔽**:Windows允許`127.0.0.1:P`與他人之`::`/`0.0.0.0`:P並存(舊碼因此「綠」卻讓占用者之127.0.0.1客戶端連到我們的站),故必須先偵測(四種位址實際綁定)再綁定,不以「綁得上」判定可用。
4. **E5 綁定被搶走**:`listenWithReselect(reservation, base, listenFn)`遇`EADDRINUSE`呼叫`reservation.reselect()`換下一位移;用盡(預設20次)即拋`E2E_PORT_EXHAUSTED`寫明占用者。`startServer`須保留`err.code`。
5. **E6 印出實際埠**:共用函式印`[e2e-port] 基準埠 [P] → 實際埠 [P'](位移 N)`(無占用時為`埠 [P](基準埠)`),`createFlow`另印`[e2e-port] 流程 <代號> 測試站 <origin>`。
6. **E7 畫面含埠**:本套件**無**畫面含埠之流程——不建像素標準圖(見〈e2e映射〉偏離1),比對為同一頁並排之更新後/新建兩張元素截圖;宿主頁`test/host/*`只用根相對路徑(`/bundle/`、`/host/`、`/node_modules/vue/`),無`location`/埠顯示。故無須`baseOnly`或`overlayRegions`;日後新增含埠畫面之流程須依共用套件README§2.12處理並更新本條。
7. **E8 非e2e測試之監聽埠**:`OTHER_TEST_PORTS`(`reserveE2ePorts`之`avoid`)＝本專案其他測試寫死並實際監聽之埠,實查為**空**(unit-*除單元測試自身以OS挑選之高位埠外無監聽);新增寫死監聽之測試須列入並更新PR-013。
8. **寫死之網址與埠**:`test/`內不得有`localhost:數字`、`127.0.0.1:數字`(PR-014);測試用站台網址一律`flow.origin`。

**盤點指令**(站點全集與判準:全為0或單一處即已套):
- `Grep "killPortListeners|killOwnListeners|taskkill|Stop-Process|process\.kill|\.kill\(|wmic|netstat" test/ toolg/` → 預期0(PR-015守護`test/`)
- `Grep "localhost:|127\.0\.0\.1:" test/` → 預期僅`e2e-setup.mjs`之`${port}`/`${r.port}`模板與`e2ePorts.mjs`之註解(PR-014守護)
- `Grep "\.listen\(|createServer\(" test/` → 預期僅`e2e-setup.mjs:startServer`各1處(PR-013、PR-016守護)
- `Grep "reserveBasePort|listenWithReselect" test/tools/` → 預期`e2ePorts.mjs`定義、`e2e-setup.mjs:createFlow`使用(PR-016)

**測試**:`test/unit-e2ePortReserve.test.mjs`(22案;全為真實監聽、與環境無關:測試用埠自空閒區動態挑選、期望位移由實際綁定檢查動態算出、占不到(已被他人占用)視為已占用、本機不支援該位址族(如無IPv6)則`this.skip()`並於輸出可見、開跑前清除`E2E_PORT_OFFSET`/`E2E_PORT_HOLD`、不碰真實流程埠8301~8305)。PR-001無占用即基準埠;PR-002×5占用者綁定雙棧/`127.0.0.1`/`0.0.0.0`/`::`/`::1`;PR-003不寫環境變數且各流程獨立;PR-004預約排他;PR-005`avoid`;PR-006綁定被搶走重選;PR-007重選用盡不殺;PR-008非`EADDRINUSE`原樣拋出;PR-009×3`createFlow`於三種占用者下換埠、不遮蔽占用者、teardown釋放保留;PR-010偵測後被搶走(注入偵測函數)經`startServer`之`err.code`重選;PR-011`setup`前`openCase`拋錯;PR-012～016靜態守護(基準埠表與帳本/測試檔一致、無額外監聽、無寫死網址埠、無下殺、接線)。
**實跑證據**:真實占用者驅動(`tmp/hc309/scenario.mjs`,證據夾見hc309報告)——占用基準埠後整組換埠、占用者PID存活且仍回應、被測碼打到0次、占用者127.0.0.1客戶端未被遮蔽;修前(舊碼)雙棧占用者下測試綠但103/129次探測被遮蔽、`127.0.0.1`占用者下5個e2e檔全拋錯。變異13/13擊殺。

## R07 尺寸同步與中途失敗之狀態

**規則**:
1. 圖表尺寸同步之唯一出口為`syncSize`,執行當下重查三項:圖表可用、`chartInfo.reflow`非false、容器寬高皆不為0;任一不成立即不`setSize`(隱藏容器之`setSize`會以Highcharts預設寬600重繪).百分比高度者延至下一幀,同一幀至多排定一次.
2. 已排定之同步只於圖表釋放(`releaseChart`:重建、銷毀)時取消;`'update'`模式之就地更新**不取消**:取消版於逐幀更新`options`時,2秒內128次更新仍未同步(不取消者約40毫秒),而第1點之重查已足以擋下不該執行者.
3. `releaseChart`為釋放之唯一出口,建圖結束時若無圖表(建構函數拋錯)或組件已銷毀(使用端於建圖期間之回呼內`$destroy`)即呼叫,不留圖表與偵測器.Highcharts於繪製前即把圖表登記於`Highcharts.charts`,故建構函數拋錯時以`getBuiltChart`取回(只看本次建圖後登記、容器相同者):`hasRendered`者(`chart.events.load`等回呼拋錯)照常由組件管理;只建到一半者以`discardHalfChart`銷毀,否則每失敗一次即多留一張.錯誤皆照常往外拋.
4. 舊圖`destroy`拋錯時仍以新設定建圖,錯誤照常拋出;並移除容器上之`data-highcharts-chart`標記,否則Highcharts於同容器建圖時再次銷毀該舊圖而再次拋錯,其後皆建不起來(界限:`chart.events.destroy`恆拋錯者,該舊圖仍留在`Highcharts.charts`,由使用端修正其回呼).
5. 圖表是否可用之單一判定為`isChartAlive`(有圖表且有`renderer`;使用端自行銷毀者,Highcharts已刪除其全部屬性).使用端已自行銷毀者:不同步尺寸、不偵測容器,`options`變更時`'update'`模式亦改走重建,與重建模式同一處置.凡要對圖表操作或讀其尺寸者皆用此判定;刻意不用者見下列盤點.
6. `options`變更與初建之處理不論成敗,結束時皆以`genResizeOpt`更換`resizeOpt`:無圖表或`reflow`為false即解除偵測.`'update'`模式之`chartInfo`依合併後之`chart`設定(`chartOpt`:建圖時為該次設定之`chart`,每次就地更新併入新設定之`chart`)計算,省略之`width`、`height`、`reflow`沿用先前之值,明給者(含`undefined`、`null`)覆寫,與`chart.update`之合併一致;於呼叫`chart.update`前即更新:Highcharts拋錯(如無效之系列型別)前已將新設定之`chart`併入圖表,故以新設定為準(實測`chart.options.chart.width`為新值).

**盤點指令**(站點全集:各式於`src/js/genComponent.mjs`之程式碼列,不計註解):
- `Grep "isChartAlive\(" src/js` → 定義1處、使用6處(watcher之略過判斷、watcher之`'update'`分支、`genResizeOpt`、`getChartSize`、`onDomResize`、`syncSize`).刻意不用3處:`createChart`結束時之`!vo.chart`(剛建成,只分有無)、`setReflow`包裝處之`chart && !chart.hasLoaded`(於`load`內已自行銷毀者不會再載入)、`releaseChart`之`if (chart)`(已自行銷毀者再銷毀之錯誤照常拋出,見第4點)
- `Grep "chartOpt = |chartInfo = " src/js/genComponent.mjs` → 各2處(`createChart`取代、`'update'`分支合併)
- `Grep "setSize\(" src/js` → 1處(`syncSize`);`Grep "syncSize\(" src/js` → 2處呼叫(`onDomResize`之兩分支)
- `Grep "\.destroy\(" src/js` → 2處(`releaseChart`、`discardHalfChart`);`Grep "Highcharts\.charts" src/js` → 讀取2處(`getBuiltChart`、`createChart`)、寫入1處(`discardHalfChart`);`Grep "releaseChart\(" src/js` → 3處呼叫(`createChart`、`rebuild`、`clear`)
- `Grep "requestAnimationFrame|cancelAnimationFrame" src/js` → 各1處
**測試**:`test/unit-genComponent-updateMode.test.mjs`之〈尺寸同步依執行當下之狀態〉〈updateMode為update時尺寸資訊依合併後之設定〉〈建圖、更新、銷毀中途拋錯或組件已銷毀〉三組、`test/e2e-rebuild-resource.test.mjs`(排定後改`reflow`、排定後隱藏、排定後自行銷毀、就地更新省略尺寸鍵、暫時失敗後重試、逐幀更新仍跟隨、load內銷毀、銷毀拋錯、更新與重建拋錯)

## R08 無效之options、chart與寬高

**規則**(依跨套件規格〈輸入參數之檢測機制〉:給了而無效者視同未給):
1. `options`非物件者視為`{}`,`options.chart`非物件者視為未給(不展開字串或陣列;自帶`chart`屬性之函數亦同),皆不拋錯.單一判定為`getChartOpt`,傳入Highcharts者(`cloneOptNoReflow`)與尺寸同步所依據者(`getChartOptInfo`、`genComponent`之`chartOpt`)共用,兩者不得各自判定.Vue之型別警告照常輸出:兩元件與其內之繪圖組件之`options`皆宣告`type: Object`.視為`{}`之結果依`updateMode`而異:`'rebuild'`畫出空圖表,`'update'`為合併空設定而保留原圖.
1-1. 只認`options`與`options.chart`之自有鍵,來自原型者視為未給:Highcharts合併設定時只讀自有鍵,元件另認原型上之鍵則尺寸同步所依據者與圖表實際採用者不一致.
2. `getChartOptInfo`之`fixedWidth`、`fixedHeight`與Highcharts之`getChartSize`(`highstock.src.js:36204-36227`)採用判準相同:寬為truthy、高經`parseFloat`後非0且非NaN者才視為固定;`null`、空字串、`NaN`、0與無法解析之高度字串隨容器變化.`heightByWidth`另須以`%`結尾.
3. 界限:負數、`Infinity`等Highcharts照樣採用之值不另攔截,繪製結果同直接使用Highcharts.
**盤點指令**:`Grep "chart\.(width|height|reflow)" src/js` → 程式碼列僅`getChartOptInfo.mjs`(其餘為註解);`Grep "isobj" src/js` → 僅`getChartOpt.mjs`、`cloneOptNoReflow.mjs`(後者只判定頂層是否複製);`Grep "getChartOpt\(" src/js` → 定義1處、使用4處(`cloneOptNoReflow`、`getChartOptInfo`、`genComponent`之建圖與就地更新);`Grep "type: Object" src/` → 3處(兩元件、`genComponent`)
**測試**:`test/unit-genComponent.test.mjs`、`test/e2e-rebuild-resource.test.mjs`(非物件設定、兩種`updateMode`改給字串數字布林值之結果、只認自有鍵且與直接使用Highcharts相同、無效寬高與有效寬高之對照、兩元件之型別警告)、`test/unit-genComponent-updateMode.test.mjs`(繪圖組件之型別宣告)

## R09 Highcharts初始化

**規則**:`iniHighcharts`為唯一初始化處,兩元件共用同一Highcharts.
1. 載入時無`window.document`者,`highcharts`匯出工廠函數而非Highcharts物件:原樣回傳而不拋錯,`genComponent`得最小組件(空`<div>`,宣告`options`、`updateMode`兩prop使其不被輸出為屬性).
2. 已初始化之標記記於該Highcharts物件(鍵為`Symbol.for('w-highcharts-vue.inited')`,不可列舉),不記於本模組:兩份本套件共用同一`highcharts`時,第二份見標記即略過,不以預設設定蓋掉使用端之`Highcharts.setOptions`.標記於全部步驟完成後才寫入:中途拋錯者下次呼叫重新初始化,不回傳未完成之物件.界限:1.0.114以前之版本不寫也不看此標記,與其並存者仍各自初始化.
3. 擴充標記以`iniMarkers(Highcharts)`註冊至傳入者;`window.Highcharts`仍須掛載,供w-highcharts之`getFontfamily`、`setFontfamily`取用.
**盤點指令**:`Grep "iniHighcharts\(" src/` → 定義1處、兩元件各呼叫1處;`Grep "keyInited" src/js/iniHighcharts.mjs` → 程式碼列3處(定義、判斷、寫入),寫入為函數內最後一個設定
**測試**:`test/unit-iniHighcharts.test.mjs`(各案以獨立node行程執行:highcharts於載入當下決定匯出何者)

## R10 README範例與示範所寫者須實際生效

**規則**:
1. README之範例於頁內模板亦可照用:多字之prop以連字號書寫(`update-mode`、`:update-mode`),因瀏覽器先把頁面之屬性名轉為小寫.`.vue`內不在此限.現有之多字prop只有`updateMode`.
2. 示範(`src/AppZone*.vue`)不寫本套件未載入之模組之設定,亦不寫於示範尺寸下不會成立之`responsive`規則(示範圖寬固定620).
3. README〈Highcharts modules〉所列與`src/js/iniHighcharts.mjs`載入者一致,增減模組時兩處同改.
**盤點指令**:`Grep "updateMode=" README.md` → 0處;`Grep "accessibility|responsive" src/*.vue` → 0處;`Grep "^    (HighchartsMore|Module\w+)\(Highcharts\)" src/js/iniHighcharts.mjs` → 6處
**測試**:無(文件與示範);改示範時以真瀏覽器比對改前改後各圖之截圖

## 改動範圍 → 測試檔 對照

| 改動 | 必跑 |
|---|---|
| `test/tools/e2ePorts.mjs`、`test/tools/e2e-setup.mjs`(`createFlow`/`startServer`)、`test/tools/e2eLib.mjs` | 全部,尤其`unit-e2ePortReserve` |
| `src/js/genComponent.mjs`、`getUpdateMode.mjs`、`trackResizeObserver.mjs`、`src/components/*.vue` | 全部(`npm test`,約2分鐘級) |
| `getContainerSize`、`getChartOpt`、`getChartOptInfo`、`cloneOptNoReflow` | `unit-genComponent`、`unit-genComponent-updateMode`、`e2e-rebuild-resource` |
| `genComponent.mjs`對w-component-vue之`isPropUnchanged`之匯入與watcher判斷(升級w-component-vue時亦同) | `unit-genComponent-updateMode`(接線2案)、`e2e-rebuild-resource` |
| `iniHighcharts.mjs`、`highcharts`/`w-highcharts`版本升級 | 全部,尤其`unit-iniHighcharts`、`e2e-update-mode`〈已知差異屬實〉組與`e2e-update-vs-fresh` |
| `test/host/*`、`test/tools/*` | 全部 |

## e2e映射(依role-coder-for-test-e2e範本精簡)

- 測試基礎:`test/tools/e2eLib.mjs`(單一橋接`w-package-tools-e2e`:`launchBrowser`、`pollUntil`、`assertBaselineMatch`)、`test/tools/e2e-setup.mjs`(專案組態:編譯元件、靜態站、`createFlow`)、`test/host/`(宿主頁、場景)
- 元件編譯:每個測試檔於`before`以`w-package-tools`之`rollupFiles`(同`toolg/gDistRollupComps.mjs`設定)自`src/components/WHighchartsVueAll.vue`編譯至`test/_tmp/<流程>/dist`,`after`刪除;環境變數`E2E_SRC_DIR=<含WHighchartsVueAll.vue之資料夾>`改編他版src(紅燈驗證、變異驗證),`E2E_DIST_DIR=<含w-highcharts-vue.umd.js之資料夾>`直接供應現成dist(驗證`./dist`,不編譯)
- port(固定基準埠、≥8000;被占用時自動換埠,見R06,實際埠印於`[e2e-port]`行,單一定義於`test/tools/e2ePorts.mjs`):`update-vs-fresh`8301、`navigator`8302、`rebuild-resource`8303、`update-mode`8304、`geo-like`8305
- 暫存:`test/_tmp/<流程>/`(測完即刪);失敗證據:`./testPending/`(gitignore、不自動刪)
- 偏離與依據:
  1. 不建像素標準圖(test/pics):本測試之不變式是「更新後之圖等同新建之圖」,以同一頁並排兩圖即時比對(語意快照+pixelmatch,容差8px,觀測雜訊4px)取代標準圖,故無標準圖產製/授權問題,`assertBaselineMatch`僅借其比對與三聯組證據
  2. 父層改變`options` prop以`page.evaluate`改宿主頁Vue實例之data(屬setup=父層行為,元件之輸入本來就是prop,無使用者可點之UI);使用者互動(點圖例、框選縮放、拖導覽列把手、滾輪、點資料點)一律真滑鼠`page.mouse`
  3. 無spec/流程_*.md、無`E2E-NNN`案例編號:本套件為元件庫,案例以場景id(`test/host/scen.js`)或測試標題識別,斷言對應之spec句為建議檔(`建議w-highcharts-vue修正.md`)〈驗證建議〉1~3與使用者裁定(Gitea #33,2026-11-01方案A)
  4. 每案fresh browser、fresh context;單一流程內場景各自一案,不承接
  5. 屬同一頁之並排比對,不使用假時鐘(圖資料為確定性產生)
  6. 埠(2026-11-05 hc309,R06):每流程各自`reserveE2ePorts([base], { applyEnv:false })`而非一次宣告五個埠並寫`E2E_PORT_OFFSET`——五個靜態站互不依賴、無前端/後端/redirect/CORS/種子互連,各流程獨立換埠即可,且`mocha --parallel`之多個worker不必共用位移;無`e2eShard.json`(不多開)、無逐檔runner、無`officialOnly`流程
  7. `createFlow(flow, inj)`之`inj`(`port`/`fdDist`/`reserve`)僅供`unit-e2ePortReserve`注入,五個e2e檔不傳
