import isobj from 'wsemi/src/isobj.mjs'


/**
 * 取得Highcharts設定物件之chart設定，內部使用
 *
 * 為「無效之設定視為未給」之單一判定，供cloneOptNoReflow(傳入Highcharts者)與getChartOptInfo(尺寸同步所依據者)共用，使兩者採用同一份chart設定；
 * options或options.chart非物件(字串、數字、布林值、陣列、函數等)皆視為未給，自帶chart屬性之函數或陣列亦同
 *
 * @param {Object} options 輸入Highcharts設定物件
 * @returns {Object} 回傳options.chart(原參照)，視為未給者回傳{}
 * @example
 *
 * console.log(getChartOpt({ chart: { width: 500 } }))
 * // => { width: 500 }
 *
 * console.log(getChartOpt({ chart: 'abc' }))
 * // => {}
 *
 */
function getChartOpt(options) {
    let chart = isobj(options) ? options.chart : null
    return isobj(chart) ? chart : {}
}


export default getChartOpt
