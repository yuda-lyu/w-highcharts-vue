import isstr from 'wsemi/src/isstr.mjs'
import getChartOpt from './getChartOpt.mjs'


/**
 * 由Highcharts設定物件取得尺寸同步所需資訊
 *
 * reflow: options.chart.reflow給false時為false(使用者不要隨容器同步尺寸)，否則為true
 * fixedWidth/fixedHeight: Highcharts採用options.chart.width/height而不使用容器該維度之尺寸時為true；判準與Highcharts之Chart.getChartSize(highstock.src.js:36204-36227)相同，
 * 故其不採用之值(null、undefined、空字串、NaN、0，以及無法解析為數值之高度字串如'abc%')皆為false，該維度隨容器變化
 * heightByWidth: options.chart.height為Highcharts採用之百分比字串(例如'60%')時為true，高度隨寬度變化
 * 非物件之options或options.chart視為未給(見getChartOpt)
 *
 * @param {Object} [options={}] 輸入Highcharts設定物件，預設{}
 * @returns {Object} 回傳物件{reflow,fixedWidth,fixedHeight,heightByWidth}
 * @example
 *
 * console.log(getChartOptInfo({ chart: { height: '60%' } }))
 * // => { reflow: true, fixedWidth: false, fixedHeight: true, heightByWidth: true }
 *
 * console.log(getChartOptInfo({ chart: { width: '', height: NaN } }))
 * // => { reflow: true, fixedWidth: false, fixedHeight: false, heightByWidth: false }
 *
 */
function getChartOptInfo(options = {}) {

    //chart, width, height, 非物件之options或chart視為未給, 與傳入Highcharts者(cloneOptNoReflow)同一判定
    let chart = getChartOpt(options)
    let { width, height } = chart

    //reflow
    let reflow = chart.reflow !== false

    //fixedWidth, 同Highcharts之widthOption || containerBox.width
    let fixedWidth = Boolean(width)

    //fixedHeight, 同Highcharts之relativeLength(heightOption, chartWidth) || containerBox.height, 其以parseFloat解析
    let fixedHeight = Boolean(parseFloat(height))

    //heightByWidth
    let heightByWidth = fixedHeight && isstr(height) && height.endsWith('%')

    return {
        reflow,
        fixedWidth,
        fixedHeight,
        heightByWidth,
    }
}


export default getChartOptInfo
