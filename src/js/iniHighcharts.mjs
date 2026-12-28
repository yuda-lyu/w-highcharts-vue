import Highcharts from 'highcharts'
import HighchartsMore from 'highcharts/highcharts-more.js'
import ModuleStock from 'highcharts/modules/stock.js'
import ModuleAnnotations from 'highcharts/modules/annotations.js'
import ModuleHeatmap from 'highcharts/modules/heatmap.js'
import ModuleBoost from 'highcharts/modules/boost.js'
import ModuleBoostCanvas from 'highcharts/modules/boost-canvas.js'
import iniMarkers from 'w-highcharts/src/iniMarkers.mjs'
import getDefOpt from 'w-highcharts/src/getDefOpt.mjs'


let inited = false


/**
 * 初始化Highcharts, 掛載各擴充模組, 並註冊w-highcharts之擴充標記與預設設定
 * 因WHighchartsVue與WHighstockVue皆須使用, 且共用同一Highcharts實體, 故僅首次呼叫時進行初始化; 初始化中途拋錯者不算完成, 下次呼叫重新初始化
 *
 * 載入時無window.document之環境(例如伺服器端), highcharts匯出者為工廠函數而非Highcharts物件, 無從初始化, 故原樣回傳而不拋錯, 由genComponent回傳最小組件
 *
 * @returns {Object} 回傳Highcharts全域物件，無window.document之環境為highcharts之工廠函數
 */
function iniHighcharts() {

    //inited, 已初始化就直接回傳
    if (inited) {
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

    //inited, 全部完成後才設定
    inited = true

    return Highcharts
}


export default iniHighcharts
