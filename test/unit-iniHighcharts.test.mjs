//unit-iniHighcharts: Highcharts初始化於無window環境與初始化中途失敗時之行為
//highcharts於載入當下依有無window.document決定匯出物件或工廠函數, 故各案以獨立node行程執行, 不受同行程內其他測試先行載入影響
import assert from 'assert/strict'
import path from 'path'
import { spawnSync } from 'child_process'
import { fileURLToPath } from 'url'


let projRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')


//run, 於獨立node行程執行ES module程式碼, 回傳其最後以JSON輸出之物件
let run = (code) => {
    let r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: projRoot, encoding: 'utf8', windowsHide: true, timeout: 60000 })
    assert.equal(r.status, 0, r.stderr)
    return JSON.parse(r.stdout)
}


//fakeWindow, 供highcharts載入之極簡window; failMount為掛載window.Highcharts時拋錯之次數, 用以造成初始化中途失敗
let fakeWindow = (failMount) => `
    let mkEl = () => ({ style: {}, childNodes: [], setAttribute() {}, getAttribute: () => null, appendChild: (c) => c, insertBefore: (c) => c, removeChild() {}, addEventListener() {}, removeEventListener() {} })
    let document = { ...mkEl(), createElement: mkEl, createElementNS: () => ({ ...mkEl(), createSVGRect() {} }), documentElement: mkEl(), body: mkEl(), head: mkEl(), getElementsByTagName: () => [] }
    let window = { document, CustomEvent, navigator: { userAgent: 'node' }, location: { href: '' }, setTimeout, clearTimeout, Date, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, matchMedia: () => ({ matches: false, addListener() {}, addEventListener() {} }) }
    let fails = ${failMount}
    let mounted
    Object.defineProperty(window, 'Highcharts', {
        get: () => mounted,
        set: (v) => {
            if (fails > 0) {
                fails--
                throw new Error('mount fail')
            }
            mounted = v
        },
    })
    globalThis.window = window
    globalThis.document = document
`


describe('iniHighcharts', function() {

    this.timeout(90000)

    it('無window之環境(例如伺服器端): 初始化不拋錯且可重複呼叫, 不建立全域window, genComponent得僅輸出空div之最小組件', function() {
        let r = run(`
            import iniHighcharts from './src/js/iniHighcharts.mjs'
            import genComponent from './src/js/genComponent.mjs'
            let H1 = iniHighcharts()
            let H2 = iniHighcharts()
            let cs = ['Highcharts', 'Highstock'].map((name) => {
                let c = genComponent(name, H1)
                return { vnode: c.render((...args) => args), props: c.props, mounted: typeof c.mounted }
            })
            console.log(JSON.stringify({ same: H1 === H2, win: typeof window, cs }))
        `)
        let c = { vnode: ['div'], props: ['options', 'updateMode'], mounted: 'undefined' } //宣告props, 使options不被輸出為div之屬性
        assert.deepEqual(r, { same: true, win: 'undefined', cs: [c, c] })
    })

    it('有window之環境: 掛載各模組、擴充標記、預設設定與window.Highcharts, 其後呼叫回傳同一物件而不重複初始化', function() {
        let r = run(`
            ${fakeWindow(0)}
            let { default: iniHighcharts } = await import('./src/js/iniHighcharts.mjs')
            let H = iniHighcharts()
            let first = { chart: typeof H.chart, stock: typeof H.stockChart, heart: typeof H.SVGRenderer.prototype.symbols.heart, animation: H.getOptions().plotOptions.series.animation, mounted: window.Highcharts === H }
            H.setOptions({ plotOptions: { series: { animation: true } } })
            let same = iniHighcharts() === H
            console.log(JSON.stringify({ first, same, animation2: H.getOptions().plotOptions.series.animation }))
        `)
        assert.deepEqual(r.first, { chart: 'function', stock: 'function', heart: 'function', animation: false, mounted: true })
        assert.equal(r.same, true)
        assert.equal(r.animation2, true) //使用端其後之setOptions不被第二次呼叫蓋掉
    })

    it('初始化中途拋錯: 錯誤往外拋, 再次呼叫時重新初始化至完成, 不回傳未完成之Highcharts', function() {
        let r = run(`
            ${fakeWindow(1)}
            let { default: iniHighcharts } = await import('./src/js/iniHighcharts.mjs')
            let err = null
            try {
                iniHighcharts()
            }
            catch (e) {
                err = e.message
            }
            let H = iniHighcharts()
            console.log(JSON.stringify({ err, heart: typeof H.SVGRenderer.prototype.symbols.heart, animation: H.getOptions().plotOptions.series.animation, mounted: window.Highcharts === H }))
        `)
        assert.deepEqual(r, { err: 'mount fail', heart: 'function', animation: false, mounted: true })
    })

})
