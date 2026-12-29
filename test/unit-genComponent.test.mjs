import assert from 'assert'
import getContainerSize from '../src/js/getContainerSize.mjs'
import getChartOptInfo from '../src/js/getChartOptInfo.mjs'
import cloneOptNoReflow from '../src/js/cloneOptNoReflow.mjs'
import getChartOpt from '../src/js/getChartOpt.mjs'


describe('getContainerSize', function() {

    //getComputedStyle以元素之__style模擬(node無DOM)
    let winOld
    before(function() {
        winOld = global.window
        global.window = { getComputedStyle: (el) => el.__style || {} }
    })
    after(function() {
        global.window = winOld
    })
    let mk = (o) => ({
        offsetWidth: o.w,
        scrollWidth: o.sw !== undefined ? o.sw : o.w,
        offsetHeight: o.h,
        scrollHeight: o.sh !== undefined ? o.sh : o.h,
        getBoundingClientRect: () => ({ width: o.rw !== undefined ? o.rw : o.w }),
        __style: o.style || {},
    })

    it('寬高扣除padding, 與Highcharts之getStyle量測方式相同', function() {
        assert.deepStrictEqual(getContainerSize(mk({ w: 1000, h: 400, style: { paddingLeft: '20px', paddingRight: '20px', paddingTop: '10px', paddingBottom: '0px' } })), { width: 960, height: 390 })
    })

    it('寬度取offsetWidth與scrollWidth之小者', function() {
        assert.deepStrictEqual(getContainerSize(mk({ w: 1002, sw: 1000, h: 400 })), { width: 1000, height: 400 })
    })

    it('外框寬為小數時(offsetWidth進位)改以getBoundingClientRect取整, 與圖表chartWidth一致', function() {
        assert.deepStrictEqual(getContainerSize(mk({ w: 1000, rw: 999.5, h: 400 })), { width: 999, height: 400 })
    })

    it('padding大於外框時為0, 不回傳負數', function() {
        assert.deepStrictEqual(getContainerSize(mk({ w: 30, h: 0, style: { paddingLeft: '20px', paddingRight: '20px' } })), { width: 0, height: 0 })
    })

})


describe('getChartOptInfo', function() {

    it('未給chart時: 同步尺寸、寬高不固定', function() {
        assert.deepStrictEqual(getChartOptInfo({}), { reflow: true, fixedWidth: false, fixedHeight: false, heightByWidth: false })
        assert.deepStrictEqual(getChartOptInfo(), { reflow: true, fixedWidth: false, fixedHeight: false, heightByWidth: false })
    })

    it('chart.reflow給false時不同步尺寸', function() {
        assert.strictEqual(getChartOptInfo({ chart: { reflow: false } }).reflow, false)
    })

    it('chart.width、height有給(數字)時該維度固定', function() {
        let r = getChartOptInfo({ chart: { width: 500, height: 300 } })
        assert.strictEqual(r.fixedWidth, true)
        assert.strictEqual(r.fixedHeight, true)
        assert.strictEqual(r.heightByWidth, false)
    })

    it('chart.width、height為null時不固定(Highcharts以null表示依容器)', function() {
        let r = getChartOptInfo({ chart: { width: null, height: null } })
        assert.strictEqual(r.fixedWidth, false)
        assert.strictEqual(r.fixedHeight, false)
    })

    it('chart.height為百分比字串時高度隨寬度變化', function() {
        let r = getChartOptInfo({ chart: { height: '60%' } })
        assert.strictEqual(r.fixedHeight, true)
        assert.strictEqual(r.heightByWidth, true)
    })

    it('Highcharts不採用之寬高(改用容器尺寸者)不視為固定: 空字串、NaN、0、false、無法解析之高度字串', function() {
        for (let v of [undefined, null, '', NaN, 0, false]) {
            assert.deepStrictEqual(getChartOptInfo({ chart: { width: v, height: v } }), { reflow: true, fixedWidth: false, fixedHeight: false, heightByWidth: false }, String(v))
        }
        for (let v of ['abc', 'abc%', '%', '   %', '0%', '0', {}, []]) {
            let r = getChartOptInfo({ chart: { height: v } })
            assert.strictEqual(r.fixedHeight, false, JSON.stringify(v))
            assert.strictEqual(r.heightByWidth, false, JSON.stringify(v))
        }
    })

    it('Highcharts採用之寬高視為固定: 數字、數字字串、帶單位字串; 僅以%結尾者隨寬度變化', function() {
        for (let v of [300, '300', '300px', 0.5]) {
            assert.deepStrictEqual(getChartOptInfo({ chart: { width: v, height: v } }), { reflow: true, fixedWidth: true, fixedHeight: true, heightByWidth: false }, String(v))
        }
        assert.strictEqual(getChartOptInfo({ chart: { height: '60% ' } }).heightByWidth, false) //Highcharts以%結尾判定, 尾端有空白者為60px
        assert.strictEqual(getChartOptInfo({ chart: { height: '12.5%' } }).heightByWidth, true)
    })

    it('設定物件或chart非物件時視為未給, 不報錯', function() {
        for (let v of [null, 'abc', 1, true, [1, 2], { chart: 'ab' }, { chart: [1, 2] }, { chart: null }]) {
            assert.deepStrictEqual(getChartOptInfo(v), { reflow: true, fixedWidth: false, fixedHeight: false, heightByWidth: false }, JSON.stringify(v))
        }
    })

})


describe('cloneOptNoReflow', function() {

    it('回傳深層複本並關閉chart.reflow, 不改動原物件', function() {
        let o = { chart: { type: 'line' }, series: [{ data: [1, 2] }] }
        let r = cloneOptNoReflow(o)
        assert.deepStrictEqual(r, { chart: { type: 'line', reflow: false }, series: [{ data: [1, 2] }] })
        assert.deepStrictEqual(o, { chart: { type: 'line' }, series: [{ data: [1, 2] }] })
        assert.notStrictEqual(r.series, o.series)
    })

    it('函數(例如formatter)保留原參照', function() {
        let fmt = function() {
            return 'x'
        }
        let r = cloneOptNoReflow({ tooltip: { formatter: fmt } })
        assert.strictEqual(r.tooltip.formatter, fmt)
    })

    it('未給設定物件時回傳僅含chart.reflow之物件', function() {
        assert.deepStrictEqual(cloneOptNoReflow(), { chart: { reflow: false } })
        assert.deepStrictEqual(cloneOptNoReflow(null), { chart: { reflow: false } })
    })

    it('非物件之設定(字串、數字、布林值、陣列、函數)視為未給, 不報錯', function() {
        for (let v of ['abc', 1, true, [1, 2], () => 1]) {
            assert.deepStrictEqual(cloneOptNoReflow(v), { chart: { reflow: false } }, String(v))
        }
    })

    //規則帳本R08第1點: 無效之options、chart視為未給, 尺寸同步所依據者須與傳入Highcharts者一致
    it('非物件而自帶chart屬性之設定(函數、陣列), 與自帶寬高之非物件chart: 尺寸資訊與傳入Highcharts者皆視為未給', function() {
        let chart = { width: 500, height: '60%', reflow: false }
        let fn = Object.assign(() => 1, { chart })
        let arr = Object.assign([1, 2], { chart })
        let none = { reflow: true, fixedWidth: false, fixedHeight: false, heightByWidth: false }
        for (let v of [fn, arr, { chart: Object.assign(() => 1, chart) }, { chart: Object.assign([1], chart) }]) {
            assert.deepStrictEqual(getChartOpt(v), {})
            assert.deepStrictEqual(getChartOptInfo(v), none)
            assert.deepStrictEqual(cloneOptNoReflow(v), { chart: { reflow: false } })
        }

        //對照: 同一chart置於物件內者採用
        assert.ok(getChartOpt({ chart }) === chart)
        assert.deepStrictEqual(getChartOptInfo({ chart }), { reflow: false, fixedWidth: true, fixedHeight: true, heightByWidth: true })
        assert.deepStrictEqual(cloneOptNoReflow({ chart }), { chart: { width: 500, height: '60%', reflow: false } })
    })

    it('非物件之chart(字串、數字、陣列)視為未給, 不展開為數字索引鍵, 其餘設定保留', function() {
        for (let v of ['ab', 1, true, [1, 2], null, undefined]) {
            assert.deepStrictEqual(cloneOptNoReflow({ chart: v, series: [{ data: [1] }] }), { chart: { reflow: false }, series: [{ data: [1] }] }, String(v))
        }
    })

})
