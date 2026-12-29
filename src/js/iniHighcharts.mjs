import Highcharts from 'highcharts'
import HighchartsMore from 'highcharts/highcharts-more.js'
import ModuleStock from 'highcharts/modules/stock.js'
import ModuleAnnotations from 'highcharts/modules/annotations.js'
import ModuleHeatmap from 'highcharts/modules/heatmap.js'
import ModuleBoost from 'highcharts/modules/boost.js'
import ModuleBoostCanvas from 'highcharts/modules/boost-canvas.js'
import iniMarkers from 'w-highcharts/src/iniMarkers.mjs'
import getDefOpt from 'w-highcharts/src/getDefOpt.mjs'


//keyInited, 已完成初始化之標記, 記於Highcharts物件上(不可列舉), 以Symbol.for取得故各份本套件皆為同一鍵
let keyInited = Symbol.for('w-highcharts-vue.inited')


/**
 * 初始化Highcharts, 掛載各擴充模組, 並註冊w-highcharts之擴充標記與預設設定
 * 因WHighchartsVue與WHighstockVue皆須使用, 且共用同一Highcharts實體, 故僅首次呼叫時進行初始化; 初始化中途拋錯者不算完成, 下次呼叫重新初始化
 * 是否已初始化記於Highcharts物件而非本模組: 同一頁有兩份本套件而共用同一highcharts時, 第二份亦略過, 不以預設設定蓋掉使用端於其間以Highcharts.setOptions所給者
 *
 * 載入時無window.document之環境(例如伺服器端), highcharts匯出者為工廠函數而非Highcharts物件, 無從初始化, 故原樣回傳而不拋錯, 由genComponent回傳最小組件
 *
 * @returns {Object} 回傳Highcharts全域物件，無window.document之環境為highcharts之工廠函數
 */
function iniHighcharts() {

    //check, 已初始化就直接回傳
    if (Highcharts[keyInited]) {
        return Highcharts
    }

    //check, 非Highcharts物件(見上方說明)
    if (typeof Highcharts.chart !== 'function') {
        return Highcharts
    }

    //modules, highcharts@11各模組為工廠函數, 須傳入Highcharts才會掛載
    HighchartsMore(Highcharts)
    ModuleStock(Highcharts) //WHighstockVue之繪圖組件須以Highcharts.stockChart建立(見genComponent), 且兩組件共用本初始化, 故一併載入stock
    ModuleAnnotations(Highcharts)
    ModuleHeatmap(Highcharts)
    ModuleBoost(Highcharts)
    ModuleBoostCanvas(Highcharts)

    //掛載至window, w-highcharts之getFontfamily、setFontfamily經getHighchart取用window.Highcharts以存取圖上文字之字型 [w-highcharts/src/getHighchart.mjs]
    window['Highcharts'] = Highcharts

    //iniMarkers, 註冊至傳入之Highcharts
    iniMarkers(Highcharts)

    //setOptions
    Highcharts.setOptions(getDefOpt())

    //keyInited, 全部完成後才標記, 以defineProperty設定者預設為不可列舉
    Object.defineProperty(Highcharts, keyInited, { value: true })

    return Highcharts
}


export default iniHighcharts
