//e2e-rebuild-resource: 預設重建模式之資源與行為(Gitea #33)
//- Highcharts每建一圖即無條件新增一個不解除之ResizeObserver(highstock.src.js:36551-36559、呼叫處:37262), 回呼閉包持有已destroy之圖殼物件; 重建N次後存活之ResizeObserver與Highcharts.Chart物件不得隨N增長, 銷毀組件後皆解除
//- 重建不改變外觀與尺寸行為: 容器尺寸同步(v-domresize)、百分比高度、固定寬度、chart.reflow為false; 自動高度容器於圖已捲出可視區時重建不使捲動位置與容器高度改變
//- 建圖失敗(設定無效)後下一次設定變更可恢復; 含非同步載入圖片之圖亦不累積
//- 建圖、更新、銷毀中途拋錯, 使用端於回呼內銷毀組件或另建偵測器, 尺寸同步排定後設定改變或容器隱藏, 以及無效之設定與寬高
//計數: 於頁面載入前包裝window.ResizeObserver(建立數、disconnect數), 存活Chart物件數以CDP Runtime.queryObjects(Highcharts.Chart.prototype)於強制垃圾回收後計得
//父層改變options prop屬setup; 容器尺寸改變以改容器style模擬(使用者拖拉視窗/版面之結果)
import assert from 'assert'
import { launchBrowser, pollUntil, createFlow, cdpCount, sleep } from './tools/e2e-setup.mjs'


let flow = createFlow('rebuild-resource')


//roInit, 頁面載入前包裝ResizeObserver, 計建立數與disconnect數
let roInit = () => {
    let RO0 = window.ResizeObserver
    window.__ro = { created: 0, disconnected: 0 }
    window.ResizeObserver = class extends RO0 {
        constructor(cb) {
            super(cb)
            window.__ro.created++
        }
        disconnect() {
            window.__ro.disconnected++
            return super.disconnect()
        }
    }
}


describe('e2e-rebuild-resource：重建不累積資源且不改變外觀與尺寸行為', function() {

    let browser = null

    before(async function() {
        this.timeout(300000) //含rollup編譯元件
        await flow.setup()
    })

    after(async function() {
        await flow.teardown()
    })

    beforeEach(async function() {
        browser = await launchBrowser()
    })

    afterEach(async function() {
        if (browser) {
            await browser.close()
            browser = null
        }
    })

    //cycle, 於頁面內掛載元件(Highcharts)、依序改變options prop n次(每次不同資料, 皆為重建)、可選擇銷毀, 回傳掛載前後ResizeObserver存活數
    let cycle = (page, { n, destroy, mode, hasMode, kind }) => page.evaluate(async ({ n, destroy, mode, hasMode, kind }) => {
        let D = window.HCT
        let mk = (i) => (kind === 'hs' ? window.HCT_hsBase({}, 100, i + 1) : window.HCT_hcBase({}, 100, i + 1))
        let ro0 = window.__ro.created - window.__ro.disconnected
        let el = D.mkDiv()
        let U = await D.make(kind || 'hc', mk(0), el, mode, !!hasMode)
        let aliveMounted = window.__ro.created - window.__ro.disconnected
        for (let i = 1; i <= n; i++) {
            await U.update(mk(i))
        }
        let aliveEnd = window.__ro.created - window.__ro.disconnected
        let created = window.__ro.created
        if (destroy) {
            U.destroy()
            await D.sleep(50)
        }
        let aliveDestroyed = window.__ro.created - window.__ro.disconnected
        window.__last = { U: destroy ? null : U, el }
        return { ro0, aliveMounted, aliveEnd, aliveDestroyed, created }
    }, { n, destroy, mode, hasMode, kind })

    it('重建30次後存活之ResizeObserver數與掛載時相同(不隨次數增長), 銷毀組件後與掛載前相同', async function() {
        for (let kind of ['hc', 'hs']) {
            let { page, context, logs } = await flow.openCase(browser, { init: roInit })
            let r = await cycle(page, { n: 30, destroy: true, kind })
            console.log(`      [量測] ${kind}: ResizeObserver 掛載時存活${r.aliveMounted}、重建30次後存活${r.aliveEnd}、累計建立${r.created - r.ro0}、銷毀後存活${r.aliveDestroyed - r.ro0}`)
            assert.strictEqual(r.aliveEnd, r.aliveMounted, `${kind} 重建30次後存活ResizeObserver增加${r.aliveEnd - r.aliveMounted}個`)
            assert.strictEqual(r.aliveDestroyed, r.ro0, `${kind} 銷毀後仍存活${r.aliveDestroyed - r.ro0}個ResizeObserver`)
            //重建確實發生: 每次重建新建一個(Highcharts於onload建立), 故建立數至少為31
            assert.ok(r.created - r.ro0 >= 31, `${kind} 建立數${r.created - r.ro0}`)
            assert.deepStrictEqual(logs, [])
            await context.close()
        }
    })

    it('重建30次後存活之Highcharts.Chart物件數有上界(不含30個已destroy之殼), 不隨次數增長', async function() {
        let { page, context, logs } = await flow.openCase(browser, { init: roInit })
        await cycle(page, { n: 5, destroy: false })
        let c5 = await cdpCount(page, context)
        await page.evaluate(() => window.__last.U.destroy())
        await cycle(page, { n: 30, destroy: false })
        let c30 = await cdpCount(page, context)
        console.log(`      [量測] 存活Highcharts.Chart物件: 重建5次後${c5}個、重建30次後${c30}個`)
        //n=30時: 現行圖1個(另容許首圖/前一輪殘留各至多1個); 每次重建若不解除ResizeObserver則約為n+2個
        assert.ok(c30 <= 3, `存活Chart物件${c30}個`)
        assert.ok(c30 <= c5 + 1, `n=5為${c5}個, n=30為${c30}個, 隨次數增長`)
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it("updateMode為'update'時不新建圖: 更新30次後ResizeObserver建立數不增加, 銷毀後與掛載前相同", async function() {
        let { page, context, logs } = await flow.openCase(browser, { init: roInit })
        let r = await cycle(page, { n: 30, destroy: true, mode: 'update', hasMode: true })
        let created = r.created - r.ro0
        assert.ok(created <= 3, `建立數${created}`) //Highcharts之偵測器1個與v-domresize之偵測器, 更新不新增
        assert.strictEqual(r.aliveEnd, r.aliveMounted)
        assert.strictEqual(r.aliveDestroyed, r.ro0)
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('重建後舊圖物件已destroy, 組件之chart屬性為新圖物件', async function() {
        let { page, context, logs } = await flow.openCase(browser, { init: roInit })
        let r = await page.evaluate(async () => {
            let D = window.HCT
            let U = await D.make('hc', window.HCT_hcBase({}, 100, 1), D.mkDiv())
            let c0 = U.chart
            await U.update(window.HCT_hcBase({}, 100, 2))
            let c1 = U.chart
            return { same: c0 === c1, oldDestroyed: c0.renderer === undefined && c0.container === undefined, newAlive: !!c1.renderer, charts: window.Highcharts.charts.filter(Boolean).length }
        })
        assert.strictEqual(r.same, false)
        assert.strictEqual(r.oldDestroyed, true)
        assert.strictEqual(r.newAlive, true)
        assert.strictEqual(r.charts, 1) //Highcharts.charts僅含現行圖
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('圖含需非同步載入之圖片(建圖時chart.hasLoaded為false)時, 重建10次亦不累積ResizeObserver', async function() {
        let { page, context, logs } = await flow.openCase(browser, { init: roInit })
        let r = await page.evaluate(async () => {
            let D = window.HCT
            let png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
            let mk = (i) => D.merge(window.HCT_hcBase({}, 100, i + 1), { plotOptions: { series: { marker: { enabled: true, symbol: 'url(' + png + ')' } } } })
            let host = document.createElement('div')
            let el = D.mkDiv()
            el.appendChild(host)
            let ro0 = window.__ro.created - window.__ro.disconnected
            let vm = new window.Vue({ el: host, data: { opts: mk(0) }, render: function(h) { return h('w-highcharts-vue', { props: { options: this.opts } }) } })
            let hasLoadedAtMount = D.findChart(vm).hasLoaded //掛載同步後即讀: 含圖片時尚未onload(Highcharts於onload才設為true, 之前為undefined)
            await D.sleep(300)
            let aliveMounted = window.__ro.created - window.__ro.disconnected
            for (let i = 1; i <= 10; i++) {
                vm.opts = D.clone(mk(i))
                await D.sleep(150)
            }
            let aliveEnd = window.__ro.created - window.__ro.disconnected
            vm.$destroy()
            await D.sleep(50)
            return { ro0, hasLoadedAtMount, aliveMounted, aliveEnd, aliveDestroyed: window.__ro.created - window.__ro.disconnected }
        })
        assert.ok(!r.hasLoadedAtMount, '前提: 含圖片之圖掛載當下尚未載入完成(非同步onload分支)')
        assert.strictEqual(r.aliveEnd, r.aliveMounted)
        assert.ok(r.aliveMounted > r.ro0, '前提: 掛載後有存活之ResizeObserver')
        assert.strictEqual(r.aliveDestroyed, r.ro0, `銷毀後仍存活${r.aliveDestroyed - r.ro0}個ResizeObserver`)
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('建圖失敗(設定無效)後, 下一次設定變更可恢復為與新建相同, 不卡死', async function() {
        let { page, context } = await flow.openCase(browser)
        let r = await page.evaluate(async () => {
            let D = window.HCT
            let errs = []
            window.Vue.config.errorHandler = (err) => errs.push(String(err && err.message))
            let U = await D.make('hc', window.HCT_hcBase({}, 100, 1), D.mkDiv())
            await U.update(D.merge(window.HCT_hcBase({}, 100, 2), { chart: { type: 'nonexistent-type' } })) //B: 無效之系列型別, 建圖拋錯
            let afterBad = { errs: errs.slice(), hasChart: !!U.chart }
            let C = window.HCT_hcBase({}, 100, 3)
            await U.update(C)
            let N = await D.make('hc', C, D.mkDiv())
            await D.sleep(60)
            let sU = D.snap(U.chart)
            let sN = D.snap(N.chart)
            delete sU.order.names
            delete sN.order.names
            return { afterBad, diffs: D.diff(sU, sN), series: U.chart.series.length, errsEnd: errs.length }
        })
        assert.ok(r.afterBad.errs.length >= 1, '無效設定應使建圖拋錯並由Vue錯誤處理接住')
        assert.strictEqual(r.afterBad.hasChart, false) //舊圖已釋放, 新圖未建成
        assert.deepStrictEqual(r.diffs, []) //恢復後與以該設定新建者相同
        assert.strictEqual(r.series, 1)
        assert.strictEqual(r.errsEnd, r.afterBad.errs.length) //恢復後不再有錯誤
        await context.close()
    })

    //以下為重建後之外觀與尺寸行為(不得改變): v-domresize之容器尺寸同步、百分比高度、固定寬度、chart.reflow為false

    //mountBox, 於頁面內掛載元件於指定寬度之容器(高度由內容決定), 回傳box之id
    let mountBox = (page, { width, opts }) => page.evaluate(async ({ width, opts }) => {
        let D = window.HCT
        let box = document.createElement('div')
        box.id = 'box'
        box.style.cssText = 'width:' + width + 'px;'
        document.body.appendChild(box)
        let host = document.createElement('div')
        box.appendChild(host)
        window.__vm = new window.Vue({ el: host, data: { opts: opts }, render: function(h) { return h('w-highcharts-vue', { props: { options: this.opts } }) } })
        await D.sleep(100)
        return true
    }, { width, opts })
    let setOpts = (page, opts) => page.evaluate(async (opts) => {
        window.__vm.opts = window.HCT.clone(opts)
        await window.HCT.sleep(100)
    }, opts)
    let size = (page) => page.evaluate(() => {
        let c = window.HCT.findChart(window.__vm)
        return { w: c.chartWidth, h: c.chartHeight, boxW: document.getElementById('box').clientWidth }
    })
    let setBoxWidth = (page, w) => page.evaluate((w) => { document.getElementById('box').style.width = w + 'px' }, w)

    let base = { title: { text: null }, credits: { enabled: false }, chart: { animation: false }, series: [{ data: [1, 3, 2, 4] }] }

    it('重建後圖寬高跟隨容器: 容器寬度改變時圖表尺寸同步(v-domresize)', async function() {
        let { page, context, logs } = await flow.openCase(browser)
        await mountBox(page, { width: 600, opts: base })
        await setOpts(page, { ...base, series: [{ data: [4, 3, 2, 1] }] }) //重建
        let s0 = await size(page)
        assert.strictEqual(s0.w, 600)
        assert.strictEqual(s0.h, 400) //未給高度時Highcharts預設400
        await setBoxWidth(page, 450)
        await pollUntil('圖寬跟隨容器450', async () => (await size(page)).w === 450)
        await setBoxWidth(page, 700)
        await pollUntil('圖寬跟隨容器700', async () => (await size(page)).w === 700)
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('重建後百分比高度仍隨寬度變化(chart.height為60%)', async function() {
        let { page, context, logs } = await flow.openCase(browser)
        let opts = { ...base, chart: { animation: false, height: '60%' } }
        await mountBox(page, { width: 600, opts })
        await setOpts(page, { ...opts, series: [{ data: [4, 3, 2, 1] }] }) //重建
        let s0 = await size(page)
        assert.strictEqual(s0.w, 600)
        assert.strictEqual(s0.h, 360)
        await setBoxWidth(page, 500)
        await pollUntil('百分比高度跟隨寬度500', async () => {
            let s = await size(page)
            return s.w === 500 && s.h === 300
        })
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('重建後chart.width給固定值者不隨容器變化, 重建為未給固定寬度後改為跟隨容器', async function() {
        let { page, context, logs } = await flow.openCase(browser)
        let fixed = { ...base, chart: { animation: false, width: 400 } }
        await mountBox(page, { width: 600, opts: fixed })
        await setOpts(page, { ...fixed, series: [{ data: [4, 3, 2, 1] }] }) //重建, 仍固定
        await setBoxWidth(page, 500)
        await sleep(400) //負向觀察: 固定寬度不應改變, 以事件同步無法判定「不發生」, 故給短暫觀察窗
        assert.strictEqual((await size(page)).w, 400)
        await setOpts(page, base) //移除固定寬度(重建)
        await pollUntil('移除固定寬度後圖寬跟隨容器500', async () => (await size(page)).w === 500)
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('重建後chart.reflow為false者不同步容器尺寸', async function() {
        let { page, context, logs } = await flow.openCase(browser)
        let nf = { ...base, chart: { animation: false, reflow: false } }
        await mountBox(page, { width: 600, opts: nf })
        await setOpts(page, { ...nf, series: [{ data: [4, 3, 2, 1] }] }) //重建
        await setBoxWidth(page, 450)
        await sleep(400) //負向觀察窗
        assert.strictEqual((await size(page)).w, 600)
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('自動高度容器(chart.height固定、容器無高度)於圖已捲出可視區上方時重建, 捲動位置與容器高度不變', async function() {
        let { page, context, logs } = await flow.openCase(browser, { height: 600 })
        await page.evaluate(async () => {
            let D = window.HCT
            let box = document.createElement('div')
            box.id = 'box'
            box.style.cssText = 'width:600px;'
            document.body.appendChild(box)
            let sp = document.createElement('div')
            sp.style.cssText = 'height:3000px;'
            document.body.appendChild(sp)
            let host = document.createElement('div')
            box.appendChild(host)
            let o = { title: { text: null }, credits: { enabled: false }, chart: { animation: false, height: 300 }, series: [{ data: [1, 3, 2, 4] }] }
            window.__o = o
            window.__vm = new window.Vue({ el: host, data: { opts: o }, render: function(h) { return h('w-highcharts-vue', { props: { options: this.opts } }) } })
            await D.sleep(100)
            window.scrollTo(0, 800) //圖(0~300)已捲出可視區上方
            await D.sleep(100)
        })
        let m0 = await page.evaluate(() => ({ y: window.scrollY, h: document.getElementById('box').offsetHeight }))
        assert.strictEqual(m0.y, 800)
        assert.strictEqual(m0.h, 300)
        for (let i = 0; i < 5; i++) {
            await setOpts(page, { title: { text: null }, credits: { enabled: false }, chart: { animation: false, height: 300 }, series: [{ data: [i, 3, 2, 4] }] })
            let m = await page.evaluate(() => ({ y: window.scrollY, h: document.getElementById('box').offsetHeight }))
            assert.deepStrictEqual(m, m0, `第${i + 1}次重建後`)
        }
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    //以下為中途拋錯、使用端回呼、排定後狀態改變與無效輸入

    //pageLib, 頁面內輔助(window.T): mount掛載元件於指定尺寸之容器並回傳box、vm(父層)、inner(繪圖組件); base產生設定; alive為存活之ResizeObserver數; nCharts為Highcharts.charts內之圖數; errs為Vue接住之錯誤
    //winErrs為頁面未捕捉之錯誤(含ResizeObserver loop, 其不觸發Playwright之pageerror); onloads為已執行(含中途拋錯)Highcharts之Chart.onload之圖表, 供判定圖片到達後該路徑確有執行
    //afterSizeEvent, 於容器下一次尺寸改變之回報當下(元件之偵測器回呼之後、下一幀之前)執行fn一次: 偵測器依建立先後回報, 本偵測器建立於元件掛載之後; 首次回報為開始觀察時之初值故略過
    let pageLib = () => {
        let D = window.HCT
        let errs = []
        window.Vue.config.errorHandler = (err) => errs.push(String(err && err.message))
        let winErrs = []
        window.addEventListener('error', (e) => winErrs.push(e.message))
        let onloads = []
        let P = window.Highcharts.Chart.prototype
        let onload = P.onload
        P.onload = function() {
            try {
                return onload.call(this)
            }
            finally {
                onloads.push(this)
            }
        }
        window.T = {
            errs,
            winErrs,
            onloads,
            sleep: D.sleep,
            frame: () => new Promise((resolve) => requestAnimationFrame(resolve)),
            alive: () => window.__ro.created - window.__ro.disconnected,
            nCharts: () => window.Highcharts.charts.filter(Boolean).length,
            nSvg: (box) => box.querySelectorAll('svg').length,
            base: (chart, more) => ({ title: { text: null }, credits: { enabled: false }, chart: { animation: false, ...chart }, series: [{ data: [1, 3, 2, 4] }], ...more }),
            mount: async (opts, { width = 600, height = null, mode } = {}) => {
                let box = document.createElement('div')
                box.style.width = width + 'px'
                if (height) {
                    box.style.height = height + 'px'
                }
                document.body.appendChild(box)
                let host = document.createElement('div')
                box.appendChild(host)
                let vm = new window.Vue({
                    el: host,
                    data: { opts, mode },
                    render: function(h) {
                        return h('w-highcharts-vue', { props: { options: this.opts, updateMode: this.mode }, style: height ? { height: '100%' } : {} })
                    },
                })
                await D.sleep(150)
                return { box, vm, inner: vm.$children[0].$refs.$self }
            },
            afterSizeEvent: (el, fn) => {
                let n = 0
                let ro = new ResizeObserver(() => {
                    n++
                    if (n === 2) {
                        ro.disconnect()
                        fn()
                    }
                })
                ro.observe(el)
            },
        }
    }
    let openT = async () => {
        let c = await flow.openCase(browser, { init: roInit })
        await c.page.evaluate(pageLib)
        return c
    }

    //holdImage, 扣住一張圖片之回應直到放行, 模擬圖片延遲到達: url為圖片網址, arrived於瀏覽器已發出請求時完成, release放行
    let holdImage = async (page) => {
        let png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
        let url = `${flow.origin}/held.png`
        let arrive = null
        let release = null
        let arrived = new Promise((resolve) => {
            arrive = resolve
        })
        let gate = new Promise((resolve) => {
            release = resolve
        })
        await page.route(url, async (route) => {
            arrive()
            await gate
            await route.fulfill({ contentType: 'image/png', body: png })
        })
        return { url, arrived, release }
    }

    it('百分比高度之尺寸同步排定於下一幀後, 使用端自行銷毀圖表(chart.destroy): 頁面不出現錯誤, 其後設定變更仍重建並跟隨容器', async function() {
        let { page, context, logs } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let m = await T.mount(T.base({ height: '60%' }), { height: 300 }) //容器自有高度, 圖表銷毀後容器尺寸仍不為0
            let scheduled = null
            T.afterSizeEvent(m.box, () => {
                scheduled = !!m.inner.sizeFrame
                m.inner.chart.destroy()
            })
            await T.frame()
            await T.frame()
            m.box.style.width = '500px'
            await T.sleep(300)
            m.box.style.width = '450px' //銷毀後容器再改變
            await T.sleep(300)
            let killed = { winErrs: T.winErrs.slice(), errs: T.errs.slice() }
            m.vm.opts = T.base({ height: '60%' }, { series: [{ data: [9, 8, 7] }] })
            await T.sleep(150)
            m.box.style.width = '400px'
            await T.sleep(300)
            return { scheduled, killed, size: [m.inner.chart.chartWidth, m.inner.chart.chartHeight], svg: T.nSvg(m.box), nErr: T.errs.length, winErrs: T.winErrs }
        })
        assert.deepStrictEqual(r, {
            scheduled: true, //前提: 銷毀時已排定下一幀同步
            killed: { winErrs: [], errs: [] },
            size: [400, 240],
            svg: 1,
            nErr: 1, //重建時銷毀舊圖之錯誤照常拋出, 見README〈Breaking changes〉
            winErrs: [],
        })
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('圖片到達前圖表已釋放而chart.events.destroy拋錯(舊圖仍留在Highcharts.charts): 圖片到達後不增加ResizeObserver', async function() {
        for (let how of ['重建', '銷毀組件']) {
            let { page, context, logs } = await openT()
            let img = await holdImage(page)
            await page.evaluate(async (url) => {
                let T = window.T
                let destroy = () => {
                    throw new Error('destroy handler fail')
                }
                window.__ro0 = T.alive()
                window.__m = await T.mount(T.base({ events: { destroy } }, { series: [{ data: [1, 3, 2], marker: { enabled: true, symbol: `url(${url})` } }] }))
                window.__old = window.__m.inner.chart
            }, img.url)
            await img.arrived
            let a = await page.evaluate(async (how) => {
                let T = window.T
                let m = window.__m
                if (how === '重建') {
                    m.vm.opts = T.base({}, { series: [{ data: [5, 6] }] })
                }
                else {
                    m.vm.$destroy()
                }
                await T.sleep(100)
                return { alive: T.alive(), oldLoaded: T.onloads.includes(window.__old), registered: window.Highcharts.charts.includes(window.__old) }
            }, how)
            assert.deepStrictEqual([a.oldLoaded, a.registered], [false, true], `${how}: 前提, 舊圖尚未載入完成且仍登記`)
            img.release()
            await pollUntil(`${how}: 圖片到達後Highcharts對舊圖執行onload`, async () => page.evaluate(() => window.T.onloads.includes(window.__old)))
            let b = await page.evaluate(async (how) => {
                let T = window.T
                let alive = T.alive()
                if (how === '重建') {
                    window.__m.vm.$destroy()
                    await T.sleep(50)
                }
                return { alive, end: T.alive() - window.__ro0, errs: T.errs }
            }, how)
            assert.strictEqual(b.alive, a.alive, how)
            assert.strictEqual(b.end, 0, how)
            assert.deepStrictEqual(b.errs, ['destroy handler fail'], how)
            assert.deepStrictEqual(logs, [], how)
            await context.close()
        }
    })

    it('chart.events.load或render拋錯後, 圖片到達而Highcharts再次onload所建立之ResizeObserver: 銷毀組件後不留', async function() {
        //load、render: 回呼內加入含圖片之數列後拋錯(只第一次); update: 回呼拋錯後以就地更新加入含圖片之數列
        for (let how of ['load', 'render', 'update']) {
            let { page, context, logs } = await openT()
            let img = await holdImage(page)
            await page.evaluate(async ({ url, how }) => {
                let T = window.T
                let withImage = { data: [1, 3, 2], marker: { enabled: true, symbol: `url(${url})` } }
                let n = 0
                let cb = function() {
                    n++
                    if (n > 1) {
                        return
                    }
                    if (how !== 'update') {
                        this.addSeries(withImage, true, false)
                    }
                    throw new Error('callback fail')
                }
                let events = { [how === 'render' ? 'render' : 'load']: cb }
                window.__ro0 = T.alive()
                window.__m = await T.mount(T.base({ events }), { mode: how === 'update' ? 'update' : undefined })
                if (how === 'update') {
                    window.__m.vm.opts = T.base({ events }, { series: [withImage] })
                }
            }, { url: img.url, how })
            await img.arrived
            let a = await page.evaluate(() => {
                let c = window.__m.inner.chart
                return { alive: window.T.alive(), hasLoaded: !!c.hasLoaded, errs: window.T.errs.slice() }
            })
            assert.deepStrictEqual([a.hasLoaded, a.errs], [false, ['callback fail']], `${how}: 前提, 圖表仍由組件管理且載入未完成`)
            img.release()
            await pollUntil(`${how}: 圖片到達後Highcharts完成onload`, async () => page.evaluate(() => !!window.__m.inner.chart.hasLoaded))
            let b = await page.evaluate(async () => {
                let T = window.T
                let alive = T.alive()
                window.__m.vm.$destroy()
                await T.sleep(50)
                return { alive, end: T.alive() - window.__ro0, errs: T.errs.length }
            })
            assert.strictEqual(b.alive, a.alive + 1, `${how}: 前提, Highcharts於此時才建立偵測器`)
            assert.strictEqual(b.end, 0, `${how}: 銷毀後仍存活${b.end}個`)
            assert.strictEqual(b.errs, 1, how)
            assert.deepStrictEqual(logs, [], how)
            await context.close()
        }
    })

    it('updateMode為update而新設定省略chart.reflow、width、height: 沿用先前之值(不同步者仍不同步、固定者仍固定、百分比高度仍延至下一幀), 明給者覆寫後改為跟隨容器', async function() {
        let { page, context, logs } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let cs = {
                'reflow:false': { first: { reflow: false }, height: 300, restore: { reflow: true } },
                'width:400': { first: { width: 400 }, height: 300, restore: { width: null } },
                'width:400,height:200': { first: { width: 400, height: 200 }, height: 300, restore: { width: undefined, height: undefined } },
                'height:200': { first: { height: 200 }, height: 300, restore: { height: null } },
                'height:60%': { first: { height: '60%' }, height: null, restore: { height: 200 } },
            }
            let out = {}
            for (let k of Object.keys(cs)) {
                T.winErrs.length = 0
                let c = cs[k]
                let m = await T.mount(T.base(c.first), { mode: 'update', height: c.height })
                let chart = m.inner.chart
                let nSet = 0
                let setSize = chart.setSize
                chart.setSize = function(...args) {
                    nSet++
                    return setSize.apply(this, args)
                }
                let size = () => chart.chartWidth + 'x' + chart.chartHeight
                m.vm.opts = { series: [{ data: [1, 2, 3] }] } //只給變動部分
                await T.sleep(150)
                m.box.style.width = '450px'
                await T.sleep(300)
                let kept = [size(), nSet]
                m.vm.opts = { chart: c.restore, series: [{ data: [1, 2, 3] }] }
                await T.sleep(300)
                out[k] = { kept, restored: size(), same: m.inner.chart === chart, points: chart.series[0].points.length, winErrs: T.winErrs.slice() }
                m.vm.$destroy()
            }
            return out
        })
        let end = { same: true, points: 3, winErrs: [] }
        assert.deepStrictEqual(r, {
            'reflow:false': { kept: ['600x300', 0], restored: '450x300', ...end },
            'width:400': { kept: ['400x300', 0], restored: '450x300', ...end },
            'width:400,height:200': { kept: ['400x200', 0], restored: '450x300', ...end },
            'height:200': { kept: ['450x200', 1], restored: '450x300', ...end },
            'height:60%': { kept: ['450x270', 1], restored: '450x200', ...end },
        })
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('建圖因暫時之外部條件失敗後, 以內容相同之新物件重試: 重建成功; 其後內容相同之新物件照常略過', async function() {
        for (let mode of ['rebuild', 'update']) {
            let { page, context, logs } = await openT()
            let r = await page.evaluate(async (mode) => {
                let T = window.T
                let bad = true
                let tickPositioner = () => {
                    if (bad) {
                        throw new Error('temporary fail')
                    }
                }
                let mk = () => T.base({}, { yAxis: { tickPositioner } }) //每次為新物件, 內容相同(函數為同一參照)
                let m = await T.mount(mk(), { mode })
                let out = [[!!m.inner.chart, T.nSvg(m.box), T.errs.length]]
                m.vm.opts = mk()
                await T.sleep(100)
                out.push([!!m.inner.chart, T.nSvg(m.box), T.errs.length]) //仍失敗: 再試一次並再拋一次
                bad = false
                m.vm.opts = mk()
                await T.sleep(100)
                out.push([!!m.inner.chart, T.nSvg(m.box), T.errs.length])
                let c = m.inner.chart
                m.vm.opts = mk()
                await T.sleep(100)
                m.box.style.width = '450px'
                await T.sleep(300)
                return { out, same: m.inner.chart === c, w: m.inner.chart && m.inner.chart.chartWidth, nCharts: T.nCharts() }
            }, mode)
            assert.deepStrictEqual(r, { out: [[false, 0, 1], [false, 0, 2], [true, 1, 2]], same: true, w: 450, nCharts: 1 }, mode)
            assert.deepStrictEqual(logs, [], mode)
            await context.close()
        }
    })

    it('options非物件時Vue輸出型別警告(兩元件皆然), 物件則否', async function() {
        let { page, context } = await openT()
        let r = await page.evaluate(async () => {
            let D = window.HCT
            let warns = []
            let error0 = console.error //Vue 2.7以console.error輸出警告
            console.error = (...args) => warns.push(args.map(String).join(' '))
            let out = {}
            for (let kind of ['hc', 'hs']) {
                out[kind] = {}
                for (let [k, v] of [['字串', 'abc'], ['數字', 1], ['陣列', [1, 2]], ['物件', { series: [] }]]) {
                    warns.length = 0
                    let U = await D.make(kind, v, D.mkDiv())
                    out[kind][k] = warns.map((s) => s.split('\n')[0] + ' @' + (s.match(/---> <([^>]+)>/) || [])[1])
                    U.destroy()
                }
            }
            console.error = error0
            return out
        })
        //外層元件(使用端所用者)與其內之繪圖組件各警告一次
        let want = (outer, inner) => {
            let mk = (got) => [outer, inner].map((c) => `[Vue warn]: Invalid prop: type check failed for prop "options". Expected Object, got ${got} @${c}`)
            return { 字串: mk('String with value "abc".'), 數字: mk('Number with value 1.'), 陣列: mk('Array '), 物件: [] }
        }
        assert.deepStrictEqual(r, { hc: want('WHighchartsVue', 'Highcharts'), hs: want('WHighstockVue', 'Highstock') })
        await context.close()
    })

    it('百分比高度之尺寸同步排定於下一幀後, 就地更新將chart.reflow改為false: 圖表尺寸維持不變', async function() {
        let { page, context, logs } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let m = await T.mount(T.base({ height: '60%' }), { mode: 'update' })
            let scheduled = null
            T.afterSizeEvent(m.box, () => {
                scheduled = !!m.inner.sizeFrame
                m.vm.opts = T.base({ height: '60%', reflow: false })
            })
            await T.frame()
            await T.frame()
            m.box.style.width = '500px'
            await T.sleep(300) //負向觀察窗
            return { scheduled, w: m.inner.chart.chartWidth, h: m.inner.chart.chartHeight }
        })
        assert.strictEqual(r.scheduled, true, '前提: 尺寸改變時已排定下一幀同步')
        assert.deepStrictEqual([r.w, r.h], [600, 360])
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('百分比高度之尺寸同步排定於下一幀後容器隱藏: 不以隱藏之容器重繪, 恢復顯示後跟隨容器', async function() {
        let { page, context, logs } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let m = await T.mount(T.base({ height: '60%' }), { width: 700 })
            let scheduled = null
            T.afterSizeEvent(m.box, () => {
                scheduled = !!m.inner.sizeFrame
                m.box.style.display = 'none'
            })
            await T.frame()
            await T.frame()
            m.box.style.width = '500px'
            await T.sleep(300) //負向觀察窗
            let hidden = [m.inner.chart.chartWidth, m.inner.chart.chartHeight]
            m.box.style.display = ''
            await T.sleep(300)
            return { scheduled, hidden, shown: [m.inner.chart.chartWidth, m.inner.chart.chartHeight] }
        })
        assert.strictEqual(r.scheduled, true, '前提: 尺寸改變時已排定下一幀同步')
        assert.deepStrictEqual(r.hidden, [700, 420]) //隱藏期間維持原尺寸, 不為Highcharts之預設寬600
        assert.deepStrictEqual(r.shown, [500, 300])
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('就地更新且逐幀更新options時, 百分比高度之圖仍跟隨容器寬度', async function() {
        let { page, context, logs } = await openT()
        await page.evaluate(async () => {
            let T = window.T
            let m = await T.mount(T.base({ height: '60%' }), { mode: 'update' })
            window.__m = m
            window.__n = 0
            let loop = () => {
                window.__n++
                m.vm.opts = T.base({ height: '60%' }, { series: [{ data: [window.__n % 7, 3, 2, 4] }] })
                window.__loop = requestAnimationFrame(loop)
            }
            requestAnimationFrame(loop)
            await T.sleep(100)
            m.box.style.width = '500px'
        })
        await pollUntil('逐幀更新期間圖寬跟隨容器500', async () => (await page.evaluate(() => window.__m.inner.chart.chartWidth)) === 500)
        let r = await page.evaluate(() => {
            cancelAnimationFrame(window.__loop)
            return { h: window.__m.inner.chart.chartHeight, n: window.__n }
        })
        assert.strictEqual(r.h, 300)
        assert.ok(r.n > 3, `前提: 期間持續更新(${r.n}次)`)
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('chart.events.load內同步銷毀組件: 新圖立即銷毀, 不留圖表與ResizeObserver', async function() {
        let { page, context, logs } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let [ro0, c0] = [T.alive(), T.nCharts()]
            let kill = null
            let load = () => {
                if (kill) {
                    kill()
                }
            }
            let m = await T.mount(T.base({ events: { load } }))
            let mounted = { ro: T.alive() - ro0, charts: T.nCharts() - c0 }
            kill = () => m.vm.$destroy()
            m.vm.opts = T.base({ events: { load } }, { series: [{ data: [9, 8] }] })
            await T.sleep(150)
            return { mounted, destroyed: m.vm._isDestroyed, chart: !!m.inner.chart, ro: T.alive() - ro0, charts: T.nCharts() - c0, errs: T.errs }
        })
        assert.ok(r.mounted.ro > 0)
        assert.strictEqual(r.mounted.charts, 1)
        assert.deepStrictEqual({ destroyed: r.destroyed, chart: r.chart, ro: r.ro, charts: r.charts, errs: r.errs }, { destroyed: true, chart: false, ro: 0, charts: 0, errs: [] })
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('舊圖銷毀拋錯(使用端已自行destroy圖表, 或chart.events.destroy拋錯)時, options變更仍以新設定建圖, 其後變更正常', async function() {
        let { page, context } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let out = {}
            let bad = () => {
                throw new Error('destroy handler fail')
            }
            for (let k of ['自行destroy', '回呼拋錯']) {
                T.errs.length = 0
                let m = await T.mount(T.base(k === '回呼拋錯' ? { events: { destroy: bad } } : {}))
                if (k === '自行destroy') {
                    m.inner.chart.destroy()
                }
                m.vm.opts = T.base({}, { series: [{ data: [9, 8, 7] }] })
                await T.sleep(100)
                let points = [m.inner.chart ? m.inner.chart.series[0].points.length : null]
                let nErr = T.errs.length
                m.vm.opts = T.base({}, { series: [{ data: [9, 8, 7, 6, 5] }] })
                await T.sleep(100)
                points.push(m.inner.chart ? m.inner.chart.series[0].points.length : null)
                m.box.style.width = '450px'
                await T.sleep(300)
                out[k] = { nErr, nErrEnd: T.errs.length, points, svg: T.nSvg(m.box), w: m.inner.chart ? m.inner.chart.chartWidth : null }
            }
            return out
        })
        let want = { nErr: 1, nErrEnd: 1, points: [3, 5], svg: 1, w: 450 } //第一次之錯誤照常拋出, 其後不再有錯誤
        assert.deepStrictEqual(r, { '自行destroy': want, '回呼拋錯': want })
        await context.close()
    })

    it('建圖失敗不留圖表於Highcharts.charts; 就地更新模式遇已被自行銷毀之圖表改為重建; chart.events.load拋錯時圖仍跟隨容器並隨組件釋放', async function() {
        let { page, context } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let out = {}
            let none = (i) => T.base({}, { series: [{ type: 'nonexistent-type', data: [i] }] })

            //建圖失敗: 初建與連續三次重建皆失敗, 恢復後只有一張圖
            let c0 = T.nCharts()
            let m = await T.mount(none(0))
            let fails = [T.nCharts() - c0]
            for (let i = 1; i <= 3; i++) {
                m.vm.opts = none(i)
                await T.sleep(30)
                fails.push(T.nCharts() - c0)
            }
            m.vm.opts = T.base({}, { series: [{ data: [1, 2, 3] }] })
            await T.sleep(100)
            out.half = { fails, ok: [T.nCharts() - c0, T.nSvg(m.box), m.inner.chart.series[0].points.length] }
            m.vm.$destroy()
            out.half.end = T.nCharts() - c0

            //就地更新模式而圖表已被自行銷毀
            c0 = T.nCharts()
            m = await T.mount(T.base(), { mode: 'update' })
            m.inner.chart.destroy()
            m.vm.opts = T.base({}, { series: [{ data: [9, 8, 7] }] })
            await T.sleep(100)
            out.killed = [T.nCharts() - c0, T.nSvg(m.box), m.inner.chart.series ? m.inner.chart.series[0].points.length : null]
            m.vm.$destroy()

            //load回呼拋錯
            c0 = T.nCharts()
            let ro0 = T.alive()
            T.errs.length = 0
            let load = () => {
                throw new Error('load fail')
            }
            m = await T.mount(T.base({ events: { load } }))
            m.box.style.width = '450px'
            await T.sleep(300)
            out.load = { nErr: T.errs.length, w: m.inner.chart ? m.inner.chart.chartWidth : null }
            m.vm.$destroy()
            await T.sleep(100)
            out.load.end = [T.nCharts() - c0, T.alive() - ro0]
            return out
        })
        assert.deepStrictEqual(r, {
            half: { fails: [0, 0, 0, 0], ok: [1, 1, 3], end: 0 },
            killed: [1, 1, 3],
            load: { nErr: 1, w: 450, end: [0, 0] },
        })
        await context.close()
    })

    it('chart.events.load內使用端另建之ResizeObserver: 圖表重建與銷毀後仍有效', async function() {
        let { page, context, logs } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let other = document.createElement('div')
            other.style.cssText = 'width:100px;height:20px;'
            document.body.appendChild(other)
            let n = 0
            let ro = null
            let load = () => {
                if (!ro) {
                    ro = new ResizeObserver(() => {
                        n++
                    })
                    ro.observe(other)
                }
            }
            let ns = []
            let resize = async (w) => {
                let n0 = n
                other.style.width = w + 'px'
                await T.sleep(100)
                ns.push(n - n0)
            }
            let m = await T.mount(T.base({ events: { load } }))
            await resize(110)
            m.vm.opts = T.base({ events: { load } }, { series: [{ data: [5, 6] }] })
            await T.sleep(100)
            await resize(120)
            m.vm.$destroy()
            await T.sleep(50)
            await resize(130)
            return ns
        })
        assert.deepStrictEqual(r, [1, 1, 1]) //重建前、重建後、銷毀後各收到一次
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('更新或重建拋錯且新設定之chart.reflow為false: 不再跟隨容器, 亦不留偵測容器尺寸之ResizeObserver', async function() {
        let { page, context } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let out = {}
            for (let mode of ['update', 'rebuild']) {
                T.errs.length = 0
                let ro0 = T.alive()
                let m = await T.mount(T.base({}), { mode })
                m.vm.opts = T.base({ reflow: false }, { series: [{ type: 'nonexistent-type', data: [1, 2] }] })
                await T.sleep(100)
                let ro = T.alive() - ro0
                m.box.style.width = '500px'
                await T.sleep(300) //負向觀察窗
                out[mode] = { nErr: T.errs.length, chart: !!m.inner.chart, w: m.inner.chart ? m.inner.chart.chartWidth : null, ro }
                m.vm.$destroy()
            }
            return out
        })
        assert.deepStrictEqual(r, {
            update: { nErr: 1, chart: true, w: 600, ro: 1 }, //就地更新拋錯時舊圖仍在, 僅存Highcharts自建之偵測器
            rebuild: { nErr: 1, chart: false, w: null, ro: 0 },
        })
        await context.close()
    })

    it('options是否變更之判定: 內容相同之新物件與相同之函數參照不重建; 新建之函數、顯式undefined與省略之鍵視為不同而重建', async function() {
        let { page, context, logs } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let fmt = () => 'x'
            let pairs = {
                內容相同: [() => T.base({}), () => T.base({})],
                相同函數參照: [() => T.base({}, { tooltip: { formatter: fmt } }), () => T.base({}, { tooltip: { formatter: fmt } })],
                新建之函數: [() => T.base({}, { tooltip: { formatter: () => 'x' } }), () => T.base({}, { tooltip: { formatter: () => 'x' } })],
                顯式undefined: [() => T.base({}, { yAxis: {} }), () => T.base({}, { yAxis: { max: undefined } })],
            }
            let out = {}
            for (let k of Object.keys(pairs)) {
                let m = await T.mount(pairs[k][0]())
                let c = m.inner.chart
                m.vm.opts = pairs[k][1]()
                await T.sleep(50)
                out[k] = m.inner.chart !== c
            }
            return out
        })
        assert.deepStrictEqual(r, { 內容相同: false, 相同函數參照: false, 新建之函數: true, 顯式undefined: true })
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('options或其chart非物件時視為未給: 照常建圖而不拋錯, chart不含數字索引鍵', async function() {
        let { page, context } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let out = []
            for (let v of ['abc', 1, true, [1, 2], { chart: 'ab', series: [{ data: [1, 2] }] }, { chart: [1, 2], series: [{ data: [1, 2] }] }]) {
                T.errs.length = 0
                let m = await T.mount(T.base({}))
                m.vm.opts = v
                await T.sleep(50)
                out.push({ nErr: T.errs.length, svg: T.nSvg(m.box), keys: m.inner.chart ? Object.keys(m.inner.chart.userOptions.chart) : null })
            }
            return out
        })
        assert.deepStrictEqual(r, r.map(() => ({ nErr: 0, svg: 1, keys: ['reflow'] })))
        assert.strictEqual(r.length, 6)
        await context.close()
    })

    //changeToScalar, 圖已建成後options改給字串、數字、布林值, 回傳各值之結果: same為圖表是否仍為同一個, now為其後之標題與數列, 並附原圖(before)與以{}新建者(empty)供對照
    let changeToScalar = (page, mode) => page.evaluate(async (mode) => {
        let T = window.T
        let look = (m) => ({ title: m.inner.chart.options.title.text, series: m.inner.chart.series.map((s) => [s.name, s.points.map((p) => p.y)]) })
        let out = { empty: look(await T.mount({}, { mode })), rs: [] }
        for (let v of ['abc', 1, true]) {
            T.errs.length = 0
            let m = await T.mount(T.base({}, { title: { text: 'A' }, series: [{ name: 's1', data: [1, 3, 2, 4] }] }), { mode })
            let c = m.inner.chart
            let before = look(m)
            m.vm.opts = v
            await T.sleep(50)
            out.rs.push({ v, same: m.inner.chart === c, before, now: look(m), nErr: T.errs.length })
        }
        return out
    }, mode)
    let lookA = { title: 'A', series: [['s1', [1, 3, 2, 4]]] }

    it('options改給字串、數字、布林值, updateMode未給或為rebuild: 重建為空圖表, 與以{}新建者相同', async function() {
        for (let mode of [undefined, 'rebuild']) {
            let { page, context } = await openT()
            let { empty, rs } = await changeToScalar(page, mode)
            assert.deepStrictEqual(empty.series, [])
            assert.notStrictEqual(empty.title, 'A')
            assert.deepStrictEqual(rs, ['abc', 1, true].map((v) => ({ v, same: false, before: lookA, now: empty, nErr: 0 })), String(mode))
            await context.close()
        }
    })

    it('options改給字串、數字、布林值, updateMode為update: 就地更新而保留原圖', async function() {
        let { page, context } = await openT()
        let { rs } = await changeToScalar(page, 'update')
        assert.deepStrictEqual(rs, ['abc', 1, true].map((v) => ({ v, same: true, before: lookA, now: lookA, nErr: 0 })))
        await context.close()
    })

    it('options與其chart只認自有鍵: 來自原型之鍵視為未給, 與直接使用Highcharts相同', async function() {
        let { page, context, logs } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let mk = {
                原型之chart設定: () => T.base({}, { chart: Object.create({ width: 300, height: 200 }) }),
                自有之chart設定: () => T.base({}, { chart: { width: 300, height: 200 } }),
                原型之數列: () => Object.create({ series: [{ data: [1, 2] }] }),
            }
            let look = (c) => [c.chartWidth, c.chartHeight, c.series.length]
            let out = {}
            for (let k of Object.keys(mk)) {
                let m = await T.mount(mk[k](), { width: 600, height: 350 })
                let c0 = window.Highcharts.chart(window.HCT.mkDiv(600, 350), mk[k]())
                out[k] = { 元件: look(m.inner.chart), 直接: look(c0) }
                m.box.style.width = '500px'
                await T.sleep(150)
                out[k].容器變窄後 = m.inner.chart.chartWidth
            }
            return out
        })
        assert.deepStrictEqual(r, {
            原型之chart設定: { 元件: [600, 350, 1], 直接: [600, 350, 1], 容器變窄後: 500 },
            自有之chart設定: { 元件: [300, 200, 1], 直接: [300, 200, 1], 容器變窄後: 300 },
            原型之數列: { 元件: [600, 350, 0], 直接: [600, 350, 0], 容器變窄後: 500 },
        })
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

    it('chart.width、height為Highcharts不採用之值(空字串、NaN、0、無法解析之高度字串)時跟隨容器, 有效值照常固定或依比例', async function() {
        let { page, context, logs } = await openT()
        let r = await page.evaluate(async () => {
            let T = window.T
            let cs = {
                'null': { width: null, height: null },
                '空字串': { width: '', height: '' },
                'NaN': { width: NaN, height: NaN },
                '0': { width: 0, height: 0 },
                'abc%': { height: 'abc%' },
                '空白%': { height: '   %' },
                '0%': { height: '0%' },
                '300x200': { width: 300, height: 200 },
                '字串200px': { height: '200px' },
                '60%': { height: '60%' },
            }
            let ms = {}
            for (let k of Object.keys(cs)) {
                ms[k] = await T.mount(T.base(cs[k]), { width: 600, height: 350 })
            }
            let size = (m) => m.inner.chart.chartWidth + 'x' + m.inner.chart.chartHeight
            let out = {}
            for (let k of Object.keys(ms)) {
                out[k] = [size(ms[k])]
                ms[k].box.style.height = '250px' //先只改高度: 寬度未變時亦須跟隨
            }
            await T.sleep(300)
            for (let k of Object.keys(ms)) {
                out[k].push(size(ms[k]))
                ms[k].box.style.width = '500px'
            }
            await T.sleep(300)
            for (let k of Object.keys(ms)) {
                out[k].push(size(ms[k]))
            }
            return out
        })
        let follow = ['600x350', '600x250', '500x250']
        assert.deepStrictEqual(r, {
            'null': follow,
            '空字串': follow,
            'NaN': follow,
            '0': follow,
            'abc%': follow,
            '空白%': follow,
            '0%': follow,
            '300x200': ['300x200', '300x200', '300x200'],
            '字串200px': ['600x200', '600x200', '500x200'],
            '60%': ['600x360', '600x360', '500x300'],
        })
        assert.deepStrictEqual(logs, [])
        await context.close()
    })

})
