# w-highcharts-vue
A vue component for highcharts and highstock.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![language](https://img.shields.io/badge/vue-2.x-brightgreen.svg)](https://github.com/vuejs/vue) 
[![npm version](http://img.shields.io/npm/v/w-highcharts-vue.svg?style=flat)](https://npmjs.org/package/w-highcharts-vue) 
[![license](https://img.shields.io/npm/l/w-highcharts-vue.svg?style=flat)](https://npmjs.org/package/w-highcharts-vue) 
[![npm download](https://img.shields.io/npm/dt/w-highcharts-vue.svg)](https://npmjs.org/package/w-highcharts-vue) 
[![npm download](https://img.shields.io/npm/dm/w-highcharts-vue.svg)](https://npmjs.org/package/w-highcharts-vue)
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-highcharts-vue.svg)](https://www.jsdelivr.com/package/npm/w-highcharts-vue)

Highcharts is bundled in this package, no need to load it from cdn.

## 定位

以Vue2封裝highcharts與highstock之圖表元件套件

## 何時用 / 不適用

- 適用:以 Highcharts 的 `options` 畫一般圖表(`w-highcharts-vue`),或時間序列與股價圖(`w-highstock-vue`)
- 適用:`options` 常變動時以 `updateMode` 選擇重建或原地更新,元件隨容器尺寸重繪
- 不適用:要用 ECharts 或 3D 圖表者請用 w-echarts-vue
- 不適用:在 Node 端把 Highcharts 圖輸出成 PNG 請用 w-hc2png;Highcharts 的預設設定與圖上加註輔助函式請用 w-highcharts

## API 一覽

<!-- wpt:api:start files=components/WHighchartsVueAll.vue -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WHighchartsVue | [options], [updateMode] |  |
| WHighstockVue | [options], [updateMode] |  |

<!-- wpt:api:end -->

## Example
To view some examples for more understanding, visit examples:

> **all components:** [web](//yuda-lyu.github.io/w-highcharts-vue/examples/app.html) [[source code](https://github.com/yuda-lyu/w-highcharts-vue/blob/master/docs/examples/app.html)]

## Installation

### Using npm(ES6 module):
```alias
npm i w-highcharts-vue
```
Import all components:
```alias
//choose component
<w-highcharts-vue
    ...
></w-highcharts-vue>

//import
import WHighchartsVue from 'w-highcharts-vue'

//use
Vue.use(WHighchartsVue)
```
Import one component:
```alias
//choose component
<w-highcharts-vue
    ...
></w-highcharts-vue>

//import
import WHighchartsVue from 'w-highcharts-vue/src/components/WHighchartsVue.vue'

//component
Vue.component('w-highcharts-vue',WHighchartsVue)
//or
export default {
    components: {
        WHighchartsVue,
        //or
        'w-highcharts-vue': WHighchartsVue,
    },
    ...
}
```

### In a browser(UMD module):

Add script for vue.
```alias
<script src="https://cdn.jsdelivr.net/npm/vue@2.x/dist/vue.min.js"></script>
```

Add script for w-highcharts-vue.
```alias
<script src="https://yuda-lyu.github.io/w-highcharts-vue/dist/w-highcharts-vue.umd.js"></script>
```

Directly use:
```alias
//app and component
<div id="app">
    <w-highcharts-vue
        :options="options"
        update-mode="rebuild"
    ></w-highcharts-vue>
</div>

//use
Vue.use(window['w-highcharts-vue'])

//new
new Vue({
    el: '#app',
    data: {
        options: {
            ...
        }
    }
})
```

In a template written in the page itself, as above, write a prop name of more than one word with hyphens: `update-mode`, or `:update-mode` when it is bound. The browser turns the attribute names of a page into lowercase before Vue reads them, so `updateMode` arrives as `updatemode`, which is not a prop of the component. In `.vue` files and in string templates both spellings work.

## 用法

以 `options` 畫折線圖(改寫自本 README〈Components〉與 `src/AppZoneWHighchartsVue.vue`):

```vue
<template>
    <w-highcharts-vue style="width:620px;" :options="options"></w-highcharts-vue>
</template>

<script>
import Vue from 'vue'
import WHighchartsVue from 'w-highcharts-vue'

Vue.use(WHighchartsVue) //註冊w-highcharts-vue與w-highstock-vue

export default {
    data: function() {
        return {
            options: {
                title: { text: 'price' },
                series: [{ name: 'AAPL', data: [29.9, 71.5, 106.4, 129.2] }],
            },
        }
    },
}
</script>
```

## Breaking changes

### 晚於 1.0.115 之版本

| 項目 | 改前 | 改後 | 使用端該怎麼改 |
| --- | --- | --- | --- |
| 於建圖期間之回呼內銷毀元件,而該圖表之 `chart.events.destroy` 拋錯,其圖片較晚載入完成 | 留下一個 `ResizeObserver` | 不再留下 | 不必改 |

### 晚於 1.0.114 之版本

| 項目 | 改前 | 改後 | 使用端該怎麼改 |
| --- | --- | --- | --- |
| `updateMode` 為 `'update'` 時,新 `options` 省略先前給過之 `chart.width`、`chart.height` 或 `chart.reflow` | 元件視為已取消該設定:省略 `reflow: false` 後圖表開始隨容器變化,省略百分比高度後瀏覽器可能回報 `ResizeObserver loop` 錯誤 | 沿用先前之值,與 `chart.update` 之合併結果一致 | 要取消者明給:`reflow: true`、`width: null`、`height: null` |
| 目前沒有可用圖表(建圖失敗,或已自行呼叫 `chart.destroy()`)時,改給內容相同之新 `options` 物件 | 視為未變更而略過,畫面維持空白 | 重建圖表 | 不必改;不希望自行銷毀之圖表再出現者,以 `v-if` 移除元件 |
| 同一頁載入兩份本套件而共用同一份 `highcharts` | 第二份載入時重設全域預設設定,蓋掉使用端先前以 `Highcharts.setOptions` 所給者 | 第二份不再初始化,使用端之設定保留(兩份皆須為晚於 1.0.114 之版本) | 不必改 |
| 百分比高度之圖表於重繪前被自行銷毀(`chart.destroy()`) | 頁面出現 `TypeError` | 略過該次重繪 | 不必改 |
| `chart.events.destroy`、`load` 或 `render` 拋錯之圖表,其圖片較晚載入完成 | 元件銷毀後仍留下一個 `ResizeObserver` | 不再留下 | 不必改 |
| `options` 給帶有 `chart` 屬性之函數等非物件 | 不傳給 Highcharts,但仍取其 `width`、`height`、`reflow` 決定是否隨容器變化 | 整個視為未給 | 不必改 |

### 晚於 1.0.113 之版本

| 項目 | 改前 | 改後 | 使用端該怎麼改 |
| --- | --- | --- | --- |
| `options.chart.width`、`height` 給 Highcharts 不採用之值(`''`、`NaN`、`0`、無法解析之高度字串如 `'abc%'`) | 建圖時取容器尺寸,其後該維度固定,不隨容器變化 | 視為未給,隨容器變化 | 要固定者改給數字;要隨容器者不必改 |
| `options` 給字串、數字、布林值,`updateMode` 為 `'rebuild'`(預設),或圖表尚未建立 | 拋 `TypeError`,圖表空白 | 視為未給(`{}`),畫出空圖表;Vue 仍輸出型別警告 | 以拋錯判斷設定有誤者,改為自行檢查後再傳入 |
| `options` 改給字串、數字、布林值,`updateMode` 為 `'update'` 而圖表已建立 | 拋 `TypeError`,原圖保留 | 視為未給(`{}`),不拋錯,原圖保留;Vue 仍輸出型別警告 | 同上;要清空圖表者改給 `{ series: [] }` |
| `options.chart` 給字串或陣列 | 展開為數字索引鍵後傳給 Highcharts | 視為未給 | 不必改 |
| 於 `chart.events.load` 等回呼內自建之 `ResizeObserver` | 圖表重建或元件銷毀時一併被解除 | 不再解除(觀察圖表容器本身者除外,仍隨圖表解除) | 不再需要時自行呼叫 `disconnect()` |
| 於無 `window` 之環境(例如伺服器端)匯入 | 拋 `TypeError` | 不拋錯,元件輸出空 `<div>` | 不必改 |
| 重建時舊圖表銷毀拋錯(例如已自行呼叫 `chart.destroy()`,或 `chart.events.destroy` 拋錯) | 不建立新圖表,畫面空白 | 仍以新設定建立圖表,錯誤照樣拋出 | 不必改 |
| `updateMode` 為 `'update'` 而圖表已被自行銷毀(`chart.destroy()`) | 每次改 `options` 皆拋錯,畫面一直空白 | 改 `options` 時以新設定重建,其後照常就地更新 | 不必改 |
| `chart.events.load` 等建圖時之回呼拋錯 | 圖表已畫出,但元件之 `chart` 為 `null`,圖表不隨容器變化,銷毀元件時也不釋放 | 圖表仍由元件管理,錯誤照樣拋出 | 以 `chart` 為 `null` 判斷回呼失敗者,改於回呼內自行處理 |
| 建圖失敗(例如系列型別不存在) | 建到一半之圖表留在 `Highcharts.charts`,每失敗一次多一張 | 立即銷毀,錯誤照樣拋出 | 不必改 |
| 百分比高度之圖表於重繪前,`options.chart.reflow` 改為 `false` 或容器被隱藏 | 仍重繪一次尺寸 | 不重繪 | 不必改 |

## Components

| component | tag | description |
| --- | --- | --- |
| WHighchartsVue | `w-highcharts-vue` | Highcharts chart, use `options` for [highcharts settings](https://www.highcharts.com/demo) |
| WHighstockVue | `w-highstock-vue` | Highstock chart, use `options` for [highstock settings](https://www.highcharts.com/stock/demo) |

Only the own keys of `options` and of `options.chart` are used. A key inherited from a prototype (for example of an object made with `Object.create`) counts as not given, because Highcharts itself reads only own keys when it merges settings.

Use `$refs` for accessing the inner chart instance:
```alias
//template
<w-highcharts-vue
    ref="hc"
    :options="options"
></w-highcharts-vue>

//chart, an instance of Highcharts.Chart
let chart = this.$refs.hc.$refs.$self.chart
```

### Highcharts modules

These Highcharts modules are loaded by this package: `highcharts-more`, `stock`, `annotations`, `heatmap`, `boost` and `boost-canvas`. The marker symbols of `w-highcharts` are registered too.

Settings that belong to any other module (for example `accessibility`, `exporting`, `drilldown` or the series type `solidgauge`) have no effect or raise an error until you load that module yourself. Load it once, before the first chart is built, from the same version of Highcharts as the one in this package (`window.Highcharts.version`):
```alias
//npm
import WHighchartsVue from 'w-highcharts-vue'
import ModuleAccessibility from 'highcharts/modules/accessibility.js'
ModuleAccessibility(window.Highcharts)

//browser, after the script of w-highcharts-vue, with the file modules/accessibility.js of highcharts
<script src="accessibility.js"></script>
```

## updateMode

Both components accept the prop `updateMode`, which decides how a change of `options` is applied. A new object with the same content (for example an object literal in a template, recreated on every render) is not treated as a change; modifying the same object in place (for example pushing a data point) is. While there is no usable chart (building it failed, or you destroyed it yourself with `chart.destroy()`), every new object builds the chart again, even with the same content, so a failed chart can be retried with the same settings.

The content is compared with `isEqual` of lodash, so two cases count as a change although the settings look the same:

- Functions (for example `tooltip.formatter` or `chart.events.load`) are compared by reference. A function written inside the template is a new one on every render, so the chart is rebuilt (or updated) on every render. Define such functions in `methods` or at module level and pass the same reference.
- A key explicitly set to `undefined` differs from an omitted key.

| updateMode | on `options` change | zoom / navigator range / hidden legend items | same settings always give the same chart |
| --- | --- | --- | --- |
| `'rebuild'` (default) | the chart is destroyed and created again | reset | yes |
| `'update'` | `chart.update(options, true, true)` in place | kept (point selection and tooltip hover are not kept) | **no**, see below |

Any other value (not a string, or an unknown string such as `'Update'`) is treated as not given and falls back to `'rebuild'`, without an error.

```alias
<w-highcharts-vue
    :options="options"
    update-mode="update"
></w-highcharts-vue>
```

Because `'rebuild'` creates a new `Highcharts.Chart` on every change, the instance in `chart` is replaced each time: always read it again instead of keeping a reference. Versions 1.0.23 to 1.0.29 used in-place update as the default; `'rebuild'` restores the behavior of 1.0.18 and earlier (Gitea #33).

### Why `chart.update` is not the default (known issues of Highcharts `chart.update`)

`chart.update` is a *merge*, not a *replacement*, and Highcharts itself does not guarantee that an updated chart equals a newly created one. The following was observed with Highcharts 11.4.8 in a real browser (line numbers refer to `node_modules/highcharts/highstock.src.js`; the core part is the same in `highcharts.src.js`). With `update-mode="update"` you accept all of them:

1. **Omitted keys keep their old values** (`Chart.update` merges into the user options, `:37593-37594`; `Axis.update` is `merge(this.userOptions, options)`, `:21392`, documented at `:21373-21374`). Only an explicit `undefined` can override (`:412-414`), and keys whose default is not `undefined` (for example `lineWidth`) cannot be restored that way. *Consequence:* options A has `yAxis.max: 3`, options B omits it, the axis still stops at 3. The same applies to the size settings handled by this component: an omitted `chart.width`, `chart.height` or `chart.reflow` keeps its previous value, and `width: null`, `height: null` or `reflow: true` makes the chart follow the container again. Highcharts maintainers answered in [issue #14969](https://github.com/highcharts/highcharts/issues/14969) that recreating the chart is the only way to get a non-merging update.
2. **Tick interval and range can differ from a new chart.** A new chart computes the first ticks with a reduced axis length (plot height minus the room reserved for x axis labels, `Chart.render`, `:36979-37054`); an update uses the final axis length (`Chart.redraw`, `:35779`, `:35848-35851`; `len` is kept by `Axis.keepProps`, `:21472-21481`). This is independent of the options: even changing only a series name or only the data can change the result. *Consequence:* the same options and size can give a y axis of `-200..200` with step 100 when created and `-150..150` with step 50 after an update. No option-level fix exists.
3. **`Axis.keepProps` keeps the user range** (`userMin`, `userMax`, `:21472-21481`), and `hardMin = pick(axis.userMin, options.min)` (`:19520`). *Consequence:* after the user zoomed, an explicit `xAxis.min` / `max` in the new options is overridden by the old zoom.
4. **Highstock: forced `startOnTick: false` / `endOnTick: false` are lost.** With the navigator enabled Highstock forces both to `false` (`getForcedAxisOptions`, `:53535-53551`), but only when the chart or an axis is created (`:53640`, `:53660`). If your options contain `startOnTick: true`, the first update (even a data-only one) sets it back to `true`. *Consequence:* dragging the navigator handles or zooming with the mouse wheel snaps the range to tick positions, so exact times cannot be selected.
5. **Highstock: switching the navigator / scrollbar leaves the layout wrong** (`Navigator.update`, `:49042-49053`, does not remove `chart.navigator` / `chart.scrollbar`; its `getMargins` listener, `:50097-50108`, always adds the 25px navigator margin). *Consequence:* after turning the navigator off the plot area stays 25px shorter (ticks change); a chart created without a navigator never shows one after it is turned on.
6. **The grid line groups end up above the plot border after every update** (`Axis.update` destroys and recreates them, `:21223-21230`, `:20722-20736`; equal `zIndex` 1 puts the new group after the existing elements, `:11056-11064`; the plot border is created with `zIndex: 1` in `drawChartBox`, `:36846-36853`). It happens on every `chart.update`, even a data-only one. *Consequence:* light grid lines cover the `plotBorderColor` frame, whose top and right edges turn light.

There are more differences of the same kind (`Series.update` rebuilds points under some conditions, changing the series type, `responsive.rules`); see `sgud/exp/experience.md` in the repository.

`'rebuild'` has none of these differences: the chart equals the one created directly from the same options. It is also not slower than updating in place (measured with 5 series x 2000 points: about 26 ms per change against 45 ms for Highcharts, 21 ms against 39 ms for Highstock).

### ResizeObserver

Highcharts creates one `ResizeObserver` per chart on load and never disconnects it, even when `chart.reflow` is `false`; its callback keeps the destroyed chart alive, so recreating charts in a loop accumulates them (30 rebuilds left 32 `Chart` objects alive). This component records the observers which start observing the chart container while a chart is built (or later, when an image inside the chart finishes loading after the build), and disconnects them before the next rebuild and when the component is destroyed (2 objects stay alive, independent of the number of rebuilds). Observers which your own callbacks (for example `chart.events.load`) create for other elements are left alone. The component sets `chart.reflow: false` itself and follows the container size with `v-domresize`, so the disconnected observer never did anything useful.

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-highcharts-vue/global.html).
