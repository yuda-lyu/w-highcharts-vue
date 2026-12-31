import assert from 'assert'
import genComponent from '../src/js/genComponent.mjs'
import getUpdateMode from '../src/js/getUpdateMode.mjs'
import trackResizeObserver from '../src/js/trackResizeObserver.mjs'


//FakeRO, 以全域window.ResizeObserver模擬瀏覽器之ResizeObserver(node無DOM), 記錄建立、觀察對象與disconnect
class FakeRO {
    constructor(callback) {
        this.callback = callback
        this.disconnected = false
        this.observed = []
        FakeRO.all.push(this)
    }

    observe(...args) {
        this.observed.push(args)
        return 'observed'
    }

    disconnect() {
        this.disconnected = true
    }
}
FakeRO.all = []
let FakeRO_observe = FakeRO.prototype.observe


//mkRaf, 假requestAnimationFrame: 排定者待flush才執行, 可取消
function mkRaf() {
    let seq = 0
    let q = new Map()
    return {
        requestAnimationFrame: (fn) => {
            seq++
            q.set(seq, fn)
            return seq
        },
        cancelAnimationFrame: (id) => q.delete(id),
        size: () => q.size,
        flush: () => {
            let fns = [...q.values()]
            q.clear()
            fns.forEach((fn) => fn())
        },
    }
}


//mkEl, 假容器元素, w與h為可改之尺寸(隱藏時皆為0)
function mkEl(w = 500, h = 300) {
    let el = {
        w,
        h,
        removed: [],
        getBoundingClientRect: () => ({ width: el.w, height: el.h }),
        removeAttribute: (name) => el.removed.push(name),
    }
    for (let [k, s] of [['offsetWidth', 'w'], ['scrollWidth', 'w'], ['offsetHeight', 'h'], ['scrollHeight', 'h']]) {
        Object.defineProperty(el, k, { get: () => el[s] })
    }
    return el
}


//mkEnv, 以假Highcharts建構函數建立組件並模擬vm(取組件之methods與options watcher, $el為假元素)
//假建構函數如Highcharts.Chart onload之setReflow, 建圖時無條件new window.ResizeObserver(); opt.hasLoaded為false時模擬圖片非同步載入(setReflow於建構函數回傳後才被呼叫)
//opt.onLoad為建圖期間(建構函數回傳前)同步執行之使用端回呼, 如chart.events.load; fail之destroy、update、load為各階段拋錯(load者圖已畫出), half為登記後繪製途中拋錯(圖只建到一半)
function mkEnv(opt = {}) {
    let calls = []
    let charts = []
    let ctorFail = { v: false }
    let fail = { destroy: false, update: false, load: false, half: false }
    let hc = { charts: [] } //如Highcharts.charts, 建圖時登記, 銷毀後該位置為undefined
    let ctor = (el, o) => {
        if (ctorFail.v) {
            throw new Error('ctor fail')
        }
        let chart = {
            id: charts.length + 1,
            opt: o,
            hasLoaded: opt.hasLoaded !== false,
            hasRendered: !fail.half,
            renderer: {},
            renderTo: el,
            index: hc.charts.length,
            chartWidth: 500,
            chartHeight: 300,
            destroyed: false,
            destroy() {
                calls.push('destroy#' + this.id)
                if (fail.destroy) {
                    throw new Error('destroy fail')
                }
                if (!this.renderer) {
                    throw new Error('already destroyed')
                }
                this.destroyed = true
                hc.charts[this.index] = undefined
                delete this.renderer
            },
            update(...args) {
                calls.push(['update#' + this.id, ...args])
                if (fail.update) {
                    throw new Error('update fail')
                }
            },
            setSize(...args) {
                calls.push(['setSize#' + this.id, ...args])
            },
            setReflow() {
                new window.ResizeObserver(() => {}).observe(this.renderTo) //同Highcharts, 由this取容器
            },
        }
        charts.push(chart)
        hc.charts.push(chart)
        calls.push('create#' + chart.id)
        if (chart.hasLoaded) {
            chart.setReflow()
        }
        if (opt.onLoad) {
            opt.onLoad(chart)
        }
        if (fail.load) {
            throw new Error('load fail')
        }
        if (fail.half) {
            throw new Error('half fail')
        }
        return chart
    }
    hc.chart = ctor
    let comp = genComponent('Highcharts', hc)
    let vm = Object.assign({ $el: mkEl(), options: opt.options || {}, updateMode: opt.updateMode, resizeOpt: false }, comp.methods)
    let handler = comp.watch.options.handler
    return {
        comp,
        vm,
        calls,
        charts,
        hc,
        ctorFail,
        fail,
        mount: () => comp.mounted.call(vm),
        change: (nv, ov) => handler.call(vm, nv, ov),
        destroy: () => comp.beforeDestroy.call(vm),
    }
}


describe('getUpdateMode', function() {

    it("'update'為就地更新, 'rebuild'為重建", function() {
        assert.strictEqual(getUpdateMode('update'), 'update')
        assert.strictEqual(getUpdateMode('rebuild'), 'rebuild')
    })

    it("未給、非字串、未知字串(含大小寫不同、前後空白)視為未給, 改用預設'rebuild', 不報錯", function() {
        for (let v of [undefined, null, '', 'Update', 'UPDATE', ' update', 'update ', 'rebuilt', 'patch', 0, 1, true, false, {}, [], ['update'], () => 'update', Symbol('update'), NaN]) {
            assert.strictEqual(getUpdateMode(v), 'rebuild', String(typeof v))
        }
    })

})


describe('trackResizeObserver', function() {

    let winOld
    before(function() {
        winOld = global.window
    })
    after(function() {
        global.window = winOld
    })
    beforeEach(function() {
        FakeRO.all = []
        global.window = { ResizeObserver: FakeRO }
    })

    it('收集fn期間對容器開始觀察之ResizeObserver實例, 回傳fn之回傳值, 期間與其後window.ResizeObserver皆為原生, 結束即還原observe', function() {
        let list = []
        let el = {}
        let r = trackResizeObserver(() => {
            assert.ok(window.ResizeObserver === FakeRO)
            new window.ResizeObserver(() => {}).observe(el)
            new window.ResizeObserver(() => {}).observe(el)
            return 'ret'
        }, list, el)
        assert.strictEqual(r, 'ret')
        assert.strictEqual(list.length, 2)
        assert.ok(list[0] === FakeRO.all[0] && list[1] === FakeRO.all[1])
        assert.ok(window.ResizeObserver === FakeRO)
        assert.ok(FakeRO.prototype.observe === FakeRO_observe)
    })

    it('fn期間使用端另建而觀察其他元素之偵測器不收集, 僅建立而未觀察者亦不收集', function() {
        let list = []
        let el = {}
        trackResizeObserver(() => {
            new window.ResizeObserver(() => {}).observe({})
            new window.ResizeObserver(() => {})
            new window.ResizeObserver(() => {}).observe(el)
        }, list, el)
        assert.strictEqual(FakeRO.all.length, 3)
        assert.strictEqual(list.length, 1)
        assert.ok(list[0] === FakeRO.all[2])
    })

    it('observe之對象、選項、this與回傳值原樣轉給原生observe', function() {
        let el = {}
        let other = {}
        let rs = trackResizeObserver(() => {
            return [
                new window.ResizeObserver(() => {}).observe(el, { box: 'border-box' }),
                new window.ResizeObserver(() => {}).observe(other, { box: 'content-box' }),
            ]
        }, [], el)
        assert.deepStrictEqual(rs, ['observed', 'observed'])
        assert.deepStrictEqual(FakeRO.all.map((ro) => ro.observed), [[[el, { box: 'border-box' }]], [[other, { box: 'content-box' }]]])
        assert.ok(FakeRO.all[0].observed[0][0] === el)
        assert.ok(FakeRO.all[1].observed[0][0] === other)
    })

    it('fn期間之外開始觀察者不收集', function() {
        let list = []
        let el = {}
        new window.ResizeObserver(() => {}).observe(el)
        trackResizeObserver(() => {}, list, el)
        new window.ResizeObserver(() => {}).observe(el)
        assert.strictEqual(list.length, 0)
        assert.strictEqual(FakeRO.all.length, 2)
    })

    it('巢狀呼叫(建圖期間同步掛載另一圖表)各自只收集自己容器者, 結束後還原', function() {
        let [listA, listB, elA, elB] = [[], [], {}, {}]
        trackResizeObserver(() => {
            new window.ResizeObserver(() => {}).observe(elA)
            trackResizeObserver(() => {
                new window.ResizeObserver(() => {}).observe(elB)
            }, listB, elB)
        }, listA, elA)
        assert.strictEqual(listA.length, 1)
        assert.strictEqual(listB.length, 1)
        assert.ok(listA[0] === FakeRO.all[0] && listB[0] === FakeRO.all[1])
        assert.ok(FakeRO.prototype.observe === FakeRO_observe)
    })

    it('fn拋錯時仍還原observe並將錯誤往外拋, 已收集者保留', function() {
        let list = []
        let el = {}
        assert.throws(() => {
            trackResizeObserver(() => {
                new window.ResizeObserver(() => {}).observe(el)
                throw new Error('boom')
            }, list, el)
        }, /boom/)
        assert.ok(FakeRO.prototype.observe === FakeRO_observe)
        assert.strictEqual(list.length, 1)
    })

    it('全域ResizeObserver為繼承而未自訂observe之子類別時同樣收集, 結束後子類別不留自有之observe', function() {
        class SubRO extends FakeRO {}
        global.window = { ResizeObserver: SubRO }
        let list = []
        let el = {}
        trackResizeObserver(() => {
            new window.ResizeObserver(() => {}).observe(el)
        }, list, el)
        assert.strictEqual(list.length, 1)
        assert.strictEqual(Object.hasOwn(SubRO.prototype, 'observe'), false)
        assert.ok(SubRO.prototype.observe === FakeRO_observe)
    })

    it('還原後observe之屬性特徵(可否列舉等)與原先相同', function() {
        let d0 = Object.getOwnPropertyDescriptor(FakeRO.prototype, 'observe')
        trackResizeObserver(() => {}, [], {})
        assert.deepStrictEqual(Object.getOwnPropertyDescriptor(FakeRO.prototype, 'observe'), d0)
    })

    it('無ResizeObserver或無window時直接執行fn', function() {
        global.window = {}
        assert.strictEqual(trackResizeObserver(() => 1, [], {}), 1)
        delete global.window
        assert.strictEqual(trackResizeObserver(() => 2, [], {}), 2)
    })

})


describe('genComponent: updateMode與重建', function() {

    let winOld
    before(function() {
        winOld = global.window
    })
    after(function() {
        global.window = winOld
    })
    beforeEach(function() {
        FakeRO.all = []
        global.window = { ResizeObserver: FakeRO, cancelAnimationFrame: () => {} }
    })

    it('prop updateMode預設為rebuild, 且不宣告type(非預期輸入不使Vue報警)', function() {
        let { comp } = mkEnv()
        assert.strictEqual(comp.props.updateMode.default, 'rebuild')
        assert.strictEqual(comp.props.updateMode.type, undefined)
    })

    it('prop options宣告type為Object(非物件時Vue輸出型別警告), 預設為每次新建之空物件', function() {
        let { comp } = mkEnv()
        assert.strictEqual(comp.props.options.type, Object)
        assert.deepStrictEqual(comp.props.options.default(), {})
        let o = comp.props.options.default()
        assert.ok(o !== comp.props.options.default())
    })

    it('預設: options變更即重建(先disconnect舊圖之ResizeObserver再destroy, 再以cloneOptNoReflow(新設定)建新圖), 不呼叫chart.update', function() {
        let e = mkEnv({ options: { series: [{ data: [1] }] } })
        e.mount()
        assert.deepStrictEqual(e.calls, ['create#1'])
        let nv = { chart: { type: 'bar' }, series: [{ data: [2] }] }
        e.change(nv, e.vm.options)
        assert.deepStrictEqual(e.calls, ['create#1', 'destroy#1', 'create#2'])
        assert.strictEqual(e.charts[0].destroyed, true)
        assert.ok(e.vm.chart === e.charts[1])
        assert.deepStrictEqual(e.charts[1].opt, { chart: { type: 'bar', reflow: false }, series: [{ data: [2] }] })
        assert.strictEqual(FakeRO.all.length, 2)
        assert.strictEqual(FakeRO.all[0].disconnected, true)
        assert.strictEqual(FakeRO.all[1].disconnected, false)
    })

    it('重建N次後, 建立之ResizeObserver為N+1個, 其中僅現行圖者未disconnect(存活不隨次數增長), 銷毀組件後皆disconnect', function() {
        let e = mkEnv()
        e.mount()
        for (let i = 0; i < 30; i++) {
            e.change({ series: [{ data: [i] }] }, { series: [{ data: [i - 1] }] })
        }
        assert.strictEqual(FakeRO.all.length, 31)
        assert.strictEqual(FakeRO.all.filter((ro) => !ro.disconnected).length, 1)
        assert.strictEqual(e.charts.filter((c) => !c.destroyed).length, 1)
        e.destroy()
        assert.strictEqual(FakeRO.all.filter((ro) => !ro.disconnected).length, 0)
        assert.strictEqual(e.vm.chart, null)
        assert.strictEqual(e.charts.filter((c) => !c.destroyed).length, 0)
    })

    it('建圖後window.ResizeObserver與其observe皆為原生', function() {
        let e = mkEnv()
        e.mount()
        e.change({ a: 1 }, { a: 0 })
        assert.ok(window.ResizeObserver === FakeRO)
        assert.ok(FakeRO.prototype.observe === FakeRO_observe)
    })

    it("內容相同之新物件(isPropUnchanged)不更新也不重建, 'rebuild'與'update'皆然", function() {
        for (let um of [undefined, 'rebuild', 'update']) {
            let e = mkEnv({ options: { series: [{ data: [1, 2] }] }, updateMode: um })
            e.mount()
            e.change({ series: [{ data: [1, 2] }] }, { series: [{ data: [1, 2] }] })
            assert.deepStrictEqual(e.calls, ['create#1'], String(um))
        }
    })

    it("同一參照之物件內部異動(例如push資料點, deep watcher以同一物件為新舊值觸發)視為已變更: 預設重建、'update'就地更新, 皆以異動後之內容為準", function() {
        let mk = () => ({ series: [{ data: [1, 2] }] })
        let want = { chart: { reflow: false }, series: [{ data: [1, 2, 3] }] }

        //預設與'rebuild': 銷毀舊圖並以異動後之內容新建
        for (let um of [undefined, 'rebuild']) {
            let o = mk()
            let e = mkEnv({ options: o, updateMode: um })
            e.mount()
            o.series[0].data.push(3)
            e.change(o, o)
            assert.deepStrictEqual(e.calls, ['create#1', 'destroy#1', 'create#2'], String(um))
            assert.deepStrictEqual(e.charts[1].opt, want, String(um))
        }

        //'update': 就地更新, 以異動後之內容呼叫chart.update
        let o = mk()
        let e = mkEnv({ options: o, updateMode: 'update' })
        e.mount()
        o.series[0].data.push(3)
        e.change(o, o)
        assert.deepStrictEqual(e.calls, ['create#1', ['update#1', want, true, true]])
    })

    it("updateMode為'update': 維持就地更新, 以cloneOptNoReflow(新設定)呼叫chart.update(opt, true, true), 不destroy不重建", function() {
        let e = mkEnv({ options: { series: [{ data: [1] }] }, updateMode: 'update' })
        e.mount()
        let nv = { series: [{ data: [2] }] }
        e.change(nv, e.vm.options)
        assert.deepStrictEqual(e.calls, ['create#1', ['update#1', { chart: { reflow: false }, series: [{ data: [2] }] }, true, true]])
        assert.ok(e.vm.chart === e.charts[0])
        assert.strictEqual(FakeRO.all.length, 1)
        assert.strictEqual(FakeRO.all[0].disconnected, false)
        e.destroy()
        assert.strictEqual(FakeRO.all[0].disconnected, true)
        assert.strictEqual(e.charts[0].destroyed, true)
    })

    it("updateMode為非預期值(非字串、未知字串)依K3視為未給, 用預設'rebuild'重建, 不報錯", function() {
        for (let v of [null, '', 'Update', ' update', 'foo', 1, true, {}, []]) {
            let e = mkEnv({ updateMode: v })
            e.mount()
            e.change({ a: 1 }, { a: 0 })
            assert.deepStrictEqual(e.calls, ['create#1', 'destroy#1', 'create#2'], String(typeof v) + ':' + String(v))
        }
    })

    it('重建與就地更新後皆以新refreshKey更換resizeOpt(使v-domresize重新比較), reflow給false時為false', function() {
        for (let um of ['rebuild', 'update']) {
            let e = mkEnv({ updateMode: um })
            e.mount()
            let k0 = e.vm.resizeOpt.refreshKey
            assert.ok(k0 >= 1)
            e.change({ a: 1 }, { a: 0 })
            assert.ok(e.vm.resizeOpt.refreshKey > k0, um)
            e.change({ chart: { reflow: false } }, { a: 1 })
            assert.strictEqual(e.vm.resizeOpt, false, um)
        }
    })

    it('重建時chartInfo依新設定更新(固定寬高與百分比高度)', function() {
        let e = mkEnv({ options: {} })
        e.mount()
        assert.strictEqual(e.vm.chartInfo.fixedHeight, false)
        e.change({ chart: { height: '60%' } }, {})
        assert.strictEqual(e.vm.chartInfo.fixedHeight, true)
        assert.strictEqual(e.vm.chartInfo.heightByWidth, true)
    })

    it('重建時取消尚未執行之sizeFrame(requestAnimationFrame)', function() {
        let e = mkEnv()
        e.mount()
        let cancelled = []
        window.cancelAnimationFrame = (id) => cancelled.push(id)
        e.vm.sizeFrame = 77
        e.change({ a: 1 }, { a: 0 })
        assert.deepStrictEqual(cancelled, [77])
        assert.strictEqual(e.vm.sizeFrame, null)
    })

    it('尚未掛載或已銷毀時options變更不處理(不建圖)', function() {
        let e = mkEnv()
        e.change({ a: 1 }, { a: 0 })
        assert.deepStrictEqual(e.calls, [])
        e.mount()
        e.destroy()
        e.change({ a: 2 }, { a: 1 })
        assert.deepStrictEqual(e.calls, ['create#1', 'destroy#1'])
    })

    it('重建時建構函數拋錯: 舊圖已釋放且vm.chart為null, window.ResizeObserver仍還原; 其後設定變更可重建恢復(不卡死)', function() {
        let e = mkEnv()
        e.mount()
        e.ctorFail.v = true
        assert.throws(() => e.change({ bad: 1 }, { a: 0 }), /ctor fail/)
        assert.strictEqual(e.vm.chart, null)
        assert.strictEqual(e.charts[0].destroyed, true)
        assert.ok(FakeRO.prototype.observe === FakeRO_observe)
        e.ctorFail.v = false
        e.change({ ok: 1 }, { bad: 1 })
        assert.ok(e.vm.chart === e.charts[1])
        assert.strictEqual(e.charts[1].destroyed, false)
    })

    it("updateMode為'update'但先前建圖失敗致無圖表時, 改以重建恢復", function() {
        let e = mkEnv({ updateMode: 'update' })
        e.ctorFail.v = true
        assert.throws(() => e.mount(), /ctor fail/)
        assert.strictEqual(e.vm.chart, null)
        e.ctorFail.v = false
        e.change({ ok: 1 }, {})
        assert.ok(e.vm.chart === e.charts[0])
    })

    it('圖片非同步載入(建構函數回傳時chart.hasLoaded為false), 載入完成才呼叫setReflow所建立之ResizeObserver同樣被收集並於重建時disconnect', function() {
        let e = mkEnv({ hasLoaded: false })
        e.mount()
        assert.strictEqual(FakeRO.all.length, 0)
        e.charts[0].setReflow() //模擬圖片載入完成, Highcharts onload呼叫setReflow
        assert.strictEqual(FakeRO.all.length, 1)
        assert.ok(FakeRO.prototype.observe === FakeRO_observe)
        e.change({ a: 1 }, { a: 0 })
        assert.strictEqual(FakeRO.all[0].disconnected, true)
        assert.strictEqual(e.charts[0].destroyed, true)
    })

})


describe('genComponent: 尺寸同步依執行當下之狀態', function() {

    let winOld
    let raf
    before(function() {
        winOld = global.window
    })
    after(function() {
        global.window = winOld
    })
    beforeEach(function() {
        FakeRO.all = []
        raf = mkRaf()
        global.window = { ResizeObserver: FakeRO, getComputedStyle: () => ({}), requestAnimationFrame: raf.requestAnimationFrame, cancelAnimationFrame: raf.cancelAnimationFrame }
    })
    let setSizes = (e) => e.calls.filter((c) => Array.isArray(c) && c[0].startsWith('setSize#'))
    let pct = (more) => ({ chart: { height: '60%', ...more } })

    it('容器尺寸改變時同步圖表尺寸: 一般設定當下即setSize(依容器重算且無動畫), 百分比高度延至下一幀且同一幀內只排定一次', function() {
        let e = mkEnv()
        e.mount()
        e.vm.onDomResize()
        assert.deepStrictEqual(setSizes(e), [['setSize#1', undefined, undefined, false]])
        assert.strictEqual(raf.size(), 0)

        let p = mkEnv({ options: pct() })
        p.mount()
        p.vm.onDomResize()
        p.vm.onDomResize()
        assert.deepStrictEqual(setSizes(p), [])
        assert.strictEqual(raf.size(), 1)
        raf.flush()
        assert.deepStrictEqual(setSizes(p), [['setSize#1', undefined, undefined, false]])
        p.vm.onDomResize() //前一次執行後可再排定
        assert.strictEqual(raf.size(), 1)
    })

    it('已排定下一幀同步後, 就地更新(updateMode為update)將chart.reflow改為false: 該幀不再同步', function() {
        let e = mkEnv({ options: pct(), updateMode: 'update' })
        e.mount()
        e.vm.onDomResize()
        e.change(pct({ reflow: false }), pct())
        raf.flush()
        assert.deepStrictEqual(setSizes(e), [])
        assert.strictEqual(e.vm.resizeOpt, false)
    })

    it('已排定下一幀同步後容器隱藏(寬或高為0): 該幀不同步, 恢復顯示後可再同步', function() {
        for (let [w, h] of [[0, 0], [0, 300], [500, 0]]) {
            let e = mkEnv({ options: pct() })
            e.mount()
            e.vm.onDomResize()
            e.vm.$el.w = w
            e.vm.$el.h = h
            raf.flush()
            assert.deepStrictEqual(setSizes(e), [], `${w}x${h}`)
            e.vm.$el.w = 400
            e.vm.$el.h = 240
            e.vm.onDomResize()
            raf.flush()
            assert.strictEqual(setSizes(e).length, 1, `${w}x${h}`)
        }
    })

    it('就地更新(updateMode為update)不順延已排定之同步: 更新後該幀照常同步, 故逐幀更新options時尺寸仍跟隨容器', function() {
        let e = mkEnv({ options: pct(), updateMode: 'update' })
        e.mount()
        e.vm.onDomResize()
        e.change({ ...pct(), series: [{ data: [1] }] }, pct())
        assert.strictEqual(raf.size(), 1)
        raf.flush()
        assert.strictEqual(setSizes(e).length, 1)
    })

    it('重建或銷毀後, 先前排定之同步不執行', function() {
        let e = mkEnv({ options: pct() })
        e.mount()
        e.vm.onDomResize()
        e.change({ a: 1 }, { a: 0 })
        assert.strictEqual(raf.size(), 0)
        assert.strictEqual(e.vm.sizeFrame, null)
        e.change(pct(), { a: 1 })
        e.vm.onDomResize()
        assert.strictEqual(raf.size(), 1)
        e.destroy()
        assert.strictEqual(raf.size(), 0)
        assert.deepStrictEqual(setSizes(e), [])
    })

    it('無圖表時(建圖失敗)容器尺寸改變不處理, 亦不排定', function() {
        let e = mkEnv({ options: pct() })
        e.ctorFail.v = true
        assert.throws(() => e.mount(), /ctor fail/)
        e.vm.onDomResize()
        assert.strictEqual(raf.size(), 0)
        e.vm.syncSize()
        assert.deepStrictEqual(e.calls, [])
    })

    it('供比較之圖表目前尺寸: 固定之維度為null, 無圖表時為null', function() {
        let e = mkEnv({ options: {} })
        e.mount()
        assert.deepStrictEqual(e.vm.getChartSize(), { width: 500, height: 300 })
        assert.ok(e.vm.resizeOpt.getBase === e.vm.getChartSize)
        e.change({ chart: { width: 400 } }, {})
        assert.deepStrictEqual(e.vm.getChartSize(), { width: null, height: 300 })
        e.change({ chart: { height: 200 } }, {})
        assert.deepStrictEqual(e.vm.getChartSize(), { width: 500, height: null })
        e.change({ chart: { width: '', height: NaN } }, {}) //Highcharts不採用而改用容器尺寸者須比較
        assert.deepStrictEqual(e.vm.getChartSize(), { width: 500, height: 300 })
        e.destroy()
        assert.strictEqual(e.vm.getChartSize(), null)
    })

    it('圖表已被使用端自行銷毀(chart.destroy): 已排定之同步不執行, 其後容器尺寸改變不同步亦不排定, 供比較之尺寸為null', function() {
        let p = mkEnv({ options: pct() })
        p.mount()
        p.vm.onDomResize()
        assert.strictEqual(raf.size(), 1)
        p.charts[0].destroy()
        raf.flush()
        assert.deepStrictEqual(setSizes(p), [])
        p.vm.onDomResize()
        assert.strictEqual(raf.size(), 0)
        assert.strictEqual(p.vm.getChartSize(), null)

        let e = mkEnv()
        e.mount()
        e.charts[0].destroy()
        e.vm.onDomResize()
        e.vm.syncSize()
        assert.deepStrictEqual(setSizes(e), [])
        assert.strictEqual(e.vm.getChartSize(), null)
    })

    it('使用端於chart.events.load內自行銷毀圖表: 不偵測容器尺寸(resizeOpt為false), 其後設定變更可重建並恢復偵測', function() {
        let kill = true
        let onLoad = (chart) => {
            if (kill) {
                chart.destroy()
            }
        }
        let e = mkEnv({ onLoad })
        e.mount()
        assert.strictEqual(e.vm.resizeOpt, false)
        kill = false
        assert.throws(() => e.change({ a: 1 }, { a: 0 }), /already destroyed/) //舊圖銷毀之錯誤照常往外拋
        assert.ok(e.vm.chart === e.charts[1])
        assert.ok(e.vm.resizeOpt)
    })

})


describe('genComponent: updateMode為update時尺寸資訊依合併後之設定', function() {

    let winOld
    before(function() {
        winOld = global.window
    })
    after(function() {
        global.window = winOld
    })
    beforeEach(function() {
        FakeRO.all = []
        global.window = { ResizeObserver: FakeRO, cancelAnimationFrame: () => {} }
    })
    let info = (reflow, fixedWidth, fixedHeight, heightByWidth) => ({ reflow, fixedWidth, fixedHeight, heightByWidth })

    //chart.update為合併, 省略之鍵沿用舊值(README〈Why chart.update is not the default〉第1點)
    it('新設定省略chart或其width、height、reflow: 沿用先前之值, 不恢復已停用之容器尺寸同步', function() {
        let first = { chart: { width: 400, height: '60%', reflow: false } }
        for (let nv of [{ series: [{ data: [1] }] }, { chart: {} }, { chart: { type: 'bar' } }, { chart: 'abc' }, { chart: null }, 'abc', null]) {
            let e = mkEnv({ options: first, updateMode: 'update' })
            e.mount()
            e.change(nv, first)
            assert.deepStrictEqual(e.vm.chartInfo, info(false, true, true, true), JSON.stringify(nv))
            assert.strictEqual(e.vm.resizeOpt, false, JSON.stringify(nv))
            assert.deepStrictEqual(e.vm.getChartSize(), { width: null, height: null }, JSON.stringify(nv))
            assert.strictEqual(e.calls.at(-1)[0], 'update#1')
        }
    })

    it('明給之鍵(含null、undefined)覆寫先前之值, 其餘鍵不受影響; 連續多次更新逐次累積', function() {
        let steps = [
            [{ chart: { reflow: true } }, info(true, true, true, true)],
            [{ chart: { width: null } }, info(true, false, true, true)],
            [{ chart: { height: 200 } }, info(true, false, true, false)],
            [{ series: [] }, info(true, false, true, false)],
            [{ chart: { height: undefined } }, info(true, false, false, false)],
            [{ chart: { width: 300, reflow: false } }, info(false, true, false, false)],
            [{ chart: { width: undefined, reflow: undefined } }, info(true, false, false, false)],
        ]
        let ov = { chart: { width: 400, height: '60%', reflow: false } }
        let e = mkEnv({ options: ov, updateMode: 'update' })
        e.mount()
        steps.forEach(([nv, want], i) => {
            e.change(nv, ov)
            assert.deepStrictEqual(e.vm.chartInfo, want, `第${i + 1}次`)
            assert.strictEqual(Boolean(e.vm.resizeOpt), want.reflow, `第${i + 1}次`)
            ov = nv
        })
        assert.strictEqual(e.charts.length, 1)
    })

    it('就地更新拋錯者亦依合併後之設定(Highcharts拋錯前已將新設定之chart併入圖表)', function() {
        let e = mkEnv({ options: { chart: { width: 400 } }, updateMode: 'update' })
        e.mount()
        e.fail.update = true
        assert.throws(() => e.change({ chart: { height: 200 } }, {}), /update fail/)
        assert.deepStrictEqual(e.vm.chartInfo, info(true, true, true, false))
    })

    it('重建者只依新設定, 不沿用; 其後之就地更新自重建之設定起算', function() {
        let e = mkEnv({ options: { chart: { width: 400, reflow: false } }, updateMode: 'update' })
        e.mount()
        e.vm.updateMode = 'rebuild'
        e.change({ chart: { height: 200 } }, {})
        assert.deepStrictEqual(e.vm.chartInfo, info(true, false, true, false))
        e.vm.updateMode = 'update'
        e.change({ a: 1 }, {})
        assert.deepStrictEqual(e.vm.chartInfo, info(true, false, true, false))
    })

    it('不改動使用端傳入之設定物件', function() {
        let first = { chart: { width: 400 } }
        let second = { chart: { reflow: false } }
        let e = mkEnv({ options: first, updateMode: 'update' })
        e.mount()
        e.change(second, first)
        e.change({ chart: { height: 100 } }, second)
        assert.deepStrictEqual([first, second], [{ chart: { width: 400 } }, { chart: { reflow: false } }])
    })

})


describe('genComponent: 建圖、更新、銷毀中途拋錯或組件已銷毀', function() {

    let winOld
    before(function() {
        winOld = global.window
    })
    after(function() {
        global.window = winOld
    })
    beforeEach(function() {
        FakeRO.all = []
        global.window = { ResizeObserver: FakeRO, cancelAnimationFrame: () => {} }
    })
    let alive = () => FakeRO.all.filter((ro) => !ro.disconnected).length

    it('建圖期間使用端回呼(例如chart.events.load)內同步銷毀組件: 初建與重建之新圖皆立即銷毀, 不掛回已銷毀之組件', function() {
        let kill = false
        let onLoad = () => {
            if (kill) {
                e.destroy()
            }
        }
        let e = mkEnv({ onLoad })
        e.mount()
        assert.ok(e.vm.chart === e.charts[0])
        kill = true
        e.change({ a: 1 }, { a: 0 })
        assert.deepStrictEqual(e.calls, ['create#1', 'destroy#1', 'create#2', 'destroy#2'])
        assert.strictEqual(e.vm.chart, null)
        assert.strictEqual(alive(), 0)
        assert.strictEqual(e.vm.resizeOpt, false)

        FakeRO.all = []
        let e2 = mkEnv({ onLoad: () => e2.destroy() })
        e2.mount()
        assert.deepStrictEqual(e2.calls, ['create#1', 'destroy#1'])
        assert.strictEqual(e2.vm.chart, null)
        assert.strictEqual(alive(), 0)
        assert.strictEqual(e2.vm.resizeOpt, false)
    })

    it('建構函數拋錯而圖只建到一半: 該圖立即銷毀而不留於Highcharts.charts, 偵測器立即disconnect, 錯誤往外拋, 其後可重建恢復', function() {
        for (let destroyFail of [false, true]) { //銷毀亦拋錯時, 往外拋者仍為建圖之錯誤, 並移除登記與容器上之標記
            FakeRO.all = []
            let e = mkEnv()
            let registered = () => e.hc.charts.filter((c) => c).length
            e.fail.half = true
            e.fail.destroy = destroyFail
            assert.throws(() => e.mount(), /half fail/)
            assert.throws(() => e.change({ a: 1 }, { a: 0 }), /half fail/)
            assert.deepStrictEqual(e.calls, ['create#1', 'destroy#1', 'create#2', 'destroy#2'])
            assert.strictEqual(registered(), 0)
            assert.strictEqual(FakeRO.all.length, 2)
            assert.strictEqual(alive(), 0)
            assert.strictEqual(e.vm.chart, null)
            assert.strictEqual(e.vm.resizeOpt, false)
            assert.strictEqual(e.vm.$el.removed.length, destroyFail ? 2 : 0)
            e.fail.half = false
            e.fail.destroy = false
            e.change({ a: 2 }, { a: 1 })
            assert.ok(e.vm.chart === e.charts[2])
            assert.strictEqual(registered(), 1)
            assert.strictEqual(alive(), 1)
        }
    })

    it('圖已畫出而回呼(例如chart.events.load)拋錯: 錯誤往外拋, 圖仍由組件管理(跟隨容器、變更時重建、銷毀時釋放)', function() {
        let e = mkEnv()
        let registered = () => e.hc.charts.filter((c) => c).length
        e.fail.load = true
        assert.throws(() => e.mount(), /load fail/)
        assert.ok(e.vm.chart === e.charts[0])
        assert.ok(e.vm.resizeOpt)
        assert.throws(() => e.change({ a: 1 }, { a: 0 }), /load fail/)
        assert.ok(e.vm.chart === e.charts[1])
        assert.strictEqual(e.charts[0].destroyed, true)
        assert.strictEqual(registered(), 1)
        assert.strictEqual(alive(), 1)
        e.destroy()
        assert.strictEqual(registered(), 0)
        assert.strictEqual(alive(), 0)

        //回呼內銷毀組件後才拋錯: 不留圖
        FakeRO.all = []
        let e2 = mkEnv({ onLoad: () => e2.destroy() })
        e2.fail.load = true
        assert.throws(() => e2.mount(), /load fail/)
        assert.strictEqual(e2.vm.chart, null)
        assert.strictEqual(e2.charts[0].destroyed, true)
        assert.strictEqual(e2.vm.resizeOpt, false)
        assert.strictEqual(alive(), 0)
    })

    it('建構函數於登記前即拋錯: 不取用同容器先前遺留之圖表, 亦不取用他容器之圖表', function() {
        let e = mkEnv()
        let left = { renderTo: e.vm.$el, hasRendered: true, destroy: () => assert.fail('不應銷毀') }
        let other = { renderTo: {}, hasRendered: true, destroy: () => assert.fail('不應銷毀') }
        e.hc.charts.push(left)
        e.ctorFail.v = true
        assert.throws(() => e.mount(), /ctor fail/)
        assert.strictEqual(e.vm.chart, null)

        //他容器之圖於建圖期間登記
        let f = mkEnv({ onLoad: () => f.hc.charts.push(other) })
        f.fail.half = true
        assert.throws(() => f.mount(), /half fail/)
        assert.strictEqual(f.vm.chart, null)
        assert.ok(f.hc.charts.filter((c) => c).length === 1 && f.hc.charts[1] === other)
        assert.strictEqual(f.charts[0].destroyed, true)
    })

    it('updateMode為update而使用端已自行銷毀圖表: 改以新設定重建, 其後照常就地更新', function() {
        let e = mkEnv({ updateMode: 'update' })
        e.mount()
        e.charts[0].destroy()
        assert.throws(() => e.change({ a: 1 }, { a: 0 }), /already destroyed/) //與重建模式相同, 舊圖銷毀之錯誤照常往外拋
        assert.ok(e.vm.chart === e.charts[1])
        e.change({ a: 2 }, { a: 1 })
        assert.strictEqual(e.charts.length, 2)
        assert.strictEqual(e.calls.at(-1)[0], 'update#2')
        assert.strictEqual(alive(), 1)
    })

    it('重建時舊圖destroy拋錯: 仍以新設定建立新圖並更換resizeOpt, 容器上舊圖之標記已移除, 錯誤照常往外拋', function() {
        let e = mkEnv()
        e.mount()
        let k0 = e.vm.resizeOpt.refreshKey
        e.fail.destroy = true
        assert.throws(() => e.change({ series: [{ data: [2] }] }, {}), /destroy fail/)
        assert.deepStrictEqual(e.calls, ['create#1', 'destroy#1', 'create#2'])
        assert.ok(e.vm.chart === e.charts[1])
        assert.deepStrictEqual(e.charts[1].opt, { chart: { reflow: false }, series: [{ data: [2] }] })
        assert.deepStrictEqual(e.vm.$el.removed, ['data-highcharts-chart'])
        assert.ok(e.vm.resizeOpt.refreshKey > k0)
        assert.strictEqual(FakeRO.all[0].disconnected, true)
        assert.strictEqual(alive(), 1)

        //destroy正常時不動容器之標記
        let f = mkEnv()
        f.mount()
        f.change({ a: 1 }, { a: 0 })
        assert.deepStrictEqual(f.vm.$el.removed, [])
    })

    it('就地更新拋錯時resizeOpt仍依新設定更換(chart.reflow改為false則停止同步, 仍為true則以新refreshKey重新比較), chartInfo為新設定者', function() {
        let e = mkEnv({ options: {}, updateMode: 'update' })
        e.mount()
        let k0 = e.vm.resizeOpt.refreshKey
        e.fail.update = true
        assert.throws(() => e.change({ chart: { width: 400 } }, {}), /update fail/)
        assert.ok(e.vm.resizeOpt.refreshKey > k0)
        assert.strictEqual(e.vm.chartInfo.fixedWidth, true) //Highcharts拋錯前已將新設定之chart併入圖表
        assert.throws(() => e.change({ chart: { reflow: false } }, {}), /update fail/)
        assert.strictEqual(e.vm.resizeOpt, false)
    })

    it('重建拋錯(無圖表)時resizeOpt為false, 不再偵測容器尺寸; 恢復後重新偵測', function() {
        let e = mkEnv()
        e.mount()
        assert.ok(e.vm.resizeOpt)
        e.ctorFail.v = true
        assert.throws(() => e.change({ a: 1 }, { a: 0 }), /ctor fail/)
        assert.strictEqual(e.vm.resizeOpt, false)
        e.ctorFail.v = false
        e.change({ a: 2 }, { a: 1 })
        assert.ok(e.vm.resizeOpt)
    })

    //Highcharts銷毀圖表時若chart.events.destroy拋錯, 該圖仍留在Highcharts.charts, 其圖片到達後照樣呼叫setReflow
    it('圖片到達前圖表已釋放或已換新: 舊圖其後之setReflow不再建立ResizeObserver, 新圖者照常收集', function() {
        for (let destroyFail of [false, true]) {
            FakeRO.all = []
            let e = mkEnv({ hasLoaded: false })
            let run = (fn) => (destroyFail ? assert.throws(fn, /destroy fail/) : fn())
            e.mount()
            e.fail.destroy = destroyFail
            run(() => e.change({ a: 1 }, { a: 0 }))
            assert.ok(e.vm.chart === e.charts[1])
            e.charts[0].setReflow()
            assert.strictEqual(FakeRO.all.length, 0, `重建, 銷毀拋錯:${destroyFail}`)
            e.charts[1].setReflow()
            assert.strictEqual(FakeRO.all.length, 1)
            assert.strictEqual(alive(), 1)
            run(() => e.destroy())
            assert.strictEqual(alive(), 0)
            e.charts[1].setReflow()
            assert.strictEqual(FakeRO.all.length, 1, `銷毀組件, 銷毀拋錯:${destroyFail}`)
        }
    })

    //建圖當下即釋放之圖表: chart.events.destroy拋錯者同樣留在Highcharts.charts, 圖片到達後照樣呼叫setReflow
    it('建圖期間使用端回呼內銷毀組件, 圖片於其後才到達: 該圖destroy拋錯與否皆不建立ResizeObserver, 錯誤照常往外拋; 沒有銷毀者照常收集', function() {
        for (let [name, kill, destroyFail, n] of [
            ['銷毀組件且圖表destroy拋錯', true, true, 0],
            ['銷毀組件而圖表destroy不拋錯', true, false, 0],
            ['沒有銷毀組件', false, false, 1],
        ]) {
            for (let how of ['初建', '重建']) {
                FakeRO.all = []
                let on = how === '初建'
                let e = mkEnv({
                    hasLoaded: false,
                    onLoad: () => {
                        if (on && kill) {
                            e.fail.destroy = destroyFail
                            e.destroy()
                        }
                    },
                })
                let run = () => e.mount()
                if (how === '重建') {
                    e.mount()
                    on = true
                    run = () => e.change({ a: 1 }, { a: 0 })
                }
                if (destroyFail) {
                    assert.throws(run, /destroy fail/, `${name}, ${how}`)
                }
                else {
                    run()
                }
                let chart = e.charts.at(-1)
                assert.ok(e.vm.chart === (kill ? null : chart), `${name}, ${how}: 組件之chart`)
                chart.setReflow() //圖片到達
                assert.strictEqual(FakeRO.all.length, n, `${name}, ${how}: 建立之偵測器數`)
                assert.strictEqual(alive(), n, `${name}, ${how}: 存活之偵測器數`)
                if (!kill) {
                    e.destroy()
                    assert.strictEqual(alive(), 0, `${name}, ${how}: 其後銷毀組件`)
                }
            }
        }
    })

    //onload因回呼拋錯而中斷者chart.hasLoaded未設, 其後有圖片載入完成即再次onload
    it('圖已畫出而回呼拋錯且尚未載入完成: 其後才呼叫之setReflow所建立之ResizeObserver同樣收集, 於重建與銷毀時disconnect', function() {
        let e = mkEnv({ hasLoaded: false })
        e.fail.load = true
        assert.throws(() => e.mount(), /load fail/)
        e.charts[0].setReflow()
        assert.strictEqual(alive(), 1)
        assert.throws(() => e.change({ a: 1 }, { a: 0 }), /load fail/)
        assert.strictEqual(alive(), 0)
        e.charts[1].setReflow()
        assert.strictEqual(alive(), 1)
        e.destroy()
        assert.strictEqual(alive(), 0)
        assert.strictEqual(FakeRO.all.length, 2)
        assert.ok(FakeRO.prototype.observe === FakeRO_observe)
    })

    it('目前無可用圖表(建圖失敗或已被使用端自行銷毀)時, 內容相同之新物件亦重建, rebuild與update皆然; 恢復後照常略過', function() {
        let mk = () => ({ series: [{ data: [1, 2] }] })
        for (let um of ['rebuild', 'update']) {

            //初建失敗, 以相同內容重試: 仍失敗者照常拋錯, 成功即恢復
            let e = mkEnv({ options: mk(), updateMode: um })
            e.ctorFail.v = true
            assert.throws(() => e.mount(), /ctor fail/)
            assert.throws(() => e.change(mk(), mk()), /ctor fail/, um)
            e.ctorFail.v = false
            e.change(mk(), mk())
            assert.deepStrictEqual(e.calls, ['create#1'], um)
            assert.ok(e.vm.chart === e.charts[0])
            assert.ok(e.vm.resizeOpt)
            e.change(mk(), mk())
            assert.deepStrictEqual(e.calls, ['create#1'], um)

            //已被自行銷毀
            e.charts[0].destroy()
            assert.throws(() => e.change(mk(), mk()), /already destroyed/, um)
            assert.ok(e.vm.chart === e.charts[1])
            e.change(mk(), mk())
            assert.strictEqual(e.charts.length, 2, um)
        }
    })

    it('尚未掛載或已銷毀之組件: 內容相同之新物件亦不建圖', function() {
        let e = mkEnv()
        e.change({ a: 1 }, { a: 1 })
        e.mount()
        e.destroy()
        e.change({ a: 1 }, { a: 1 })
        assert.deepStrictEqual(e.calls, ['create#1', 'destroy#1'])
    })

    it('某一ResizeObserver之disconnect拋錯時, 圖表仍銷毀', function() {
        let e = mkEnv()
        e.mount()
        FakeRO.all[0].disconnect = () => {
            throw new Error('disconnect fail')
        }
        e.destroy()
        assert.strictEqual(e.charts[0].destroyed, true)
    })

    it('無對應建構函數時為最小組件: 輸出空div, 並宣告props使設定不被輸出為屬性', function() {
        let c = genComponent('Highmaps', { chart: () => {} })
        assert.deepStrictEqual(c.render((...args) => args), ['div'])
        assert.deepStrictEqual(c.props, ['options', 'updateMode'])
        assert.strictEqual(c.mounted, undefined)
    })

})
