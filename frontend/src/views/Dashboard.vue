<template>
  <div>
    <el-row :gutter="20" style="margin-bottom: 20px;">
      <el-col :span="4">
        <div class="stat-card">
          <div class="stat-label">机器总数</div>
          <div class="stat-value">{{ overview.total_machines }}</div>
        </div>
      </el-col>
      <el-col :span="4">
        <div class="stat-card">
          <div class="stat-label">可用机器</div>
          <div class="stat-value" style="color: #67c23a;">{{ overview.active_machines }}</div>
        </div>
      </el-col>
      <el-col :span="4">
        <div class="stat-card">
          <div class="stat-label">今日预约</div>
          <div class="stat-value" style="color: #e6a23c;">{{ overview.today_appointments }}</div>
        </div>
      </el-col>
      <el-col :span="4">
        <div class="stat-card">
          <div class="stat-label">今日取消</div>
          <div class="stat-value" style="color: #909399;">{{ overview.today_cancelled }}</div>
        </div>
      </el-col>
      <el-col :span="4">
        <div class="stat-card">
          <div class="stat-label">今日未到场</div>
          <div class="stat-value" style="color: #f56c6c;">{{ overview.today_no_show }}</div>
        </div>
      </el-col>
      <el-col :span="4">
        <div class="stat-card">
          <div class="stat-label">待维护</div>
          <div class="stat-value" style="color: #f56c6c;">{{ overview.pending_maintenance }}</div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20">
      <el-col :span="12">
        <div class="chart-card">
          <div class="chart-title">预约趋势（近30天）</div>
          <div ref="trendChartRef" class="chart-container"></div>
        </div>
      </el-col>
      <el-col :span="12">
        <div class="chart-card">
          <div class="chart-title">机器利用率</div>
          <div ref="utilizationChartRef" class="chart-container"></div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20">
      <el-col :span="12">
        <div class="chart-card">
          <div class="chart-title">反馈标签分布</div>
          <div ref="tagsChartRef" class="chart-container"></div>
        </div>
      </el-col>
      <el-col :span="12">
        <div class="chart-card">
          <div class="chart-title">待维护清单</div>
          <el-table :data="maintenanceList" style="width: 100%;" max-height="250">
            <el-table-column prop="name" label="机器名称" min-width="120" />
            <el-table-column prop="maintenance_status" label="状态" width="100">
              <template #default="{ row }">
                <el-tag :type="getTagType(row.status)" size="small">{{ row.maintenance_status }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="days_overdue" label="超期天数" width="100">
              <template #default="{ row }">
                {{ row.days_overdue ? Math.round(row.days_overdue) + '天' : '-' }}
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20">
      <el-col :span="12">
        <div class="chart-card">
          <div class="chart-title" style="color: #f56c6c;">⚠️ 频繁停用机器（近30天）</div>
          <el-table :data="frequentDisable" style="width: 100%;" max-height="250">
            <el-table-column prop="name" label="机器名称" />
            <el-table-column prop="disable_count" label="停用次数" width="100" />
            <el-table-column prop="reasons" label="原因">
              <template #default="{ row }">
                {{ (row.reasons || '').split('|').slice(0, 2).join('、') }}
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-col>
      <el-col :span="12">
        <div class="chart-card">
          <div class="chart-title" style="color: #f56c6c;">⚠️ 试转失败集中（近7天）</div>
          <el-table :data="testRunFailed" style="width: 100%;" max-height="250">
            <el-table-column prop="name" label="机器名称" />
            <el-table-column prop="failed_count" label="失败次数" width="100" />
            <el-table-column prop="notes" label="备注" />
          </el-table>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted, nextTick } from 'vue'
import * as echarts from 'echarts'
import request from '../utils/request'

const overview = ref({
  total_machines: 0,
  active_machines: 0,
  today_appointments: 0,
  today_cancelled: 0,
  today_no_show: 0,
  pending_maintenance: 0
})

const trendChartRef = ref()
const utilizationChartRef = ref()
const tagsChartRef = ref()

const maintenanceList = ref([])
const frequentDisable = ref([])
const testRunFailed = ref([])

const getTagType = (status) => {
  const types = {
    pending_maintenance: 'danger',
    disabled: 'info',
    available: 'success'
  }
  return types[status] || 'warning'
}

const loadOverview = async () => {
  overview.value = await request.get('/stats/overview')
}

const initTrendChart = async () => {
  const data = await request.get('/stats/appointment-trend?days=30')
  await nextTick()
  
  const chart = echarts.init(trendChartRef.value)
  chart.setOption({
    tooltip: { trigger: 'axis' },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: data.map(d => d.date)
    },
    yAxis: { type: 'value' },
    series: [{
      name: '预约数',
      type: 'line',
      smooth: true,
      areaStyle: { opacity: 0.3 },
      data: data.map(d => d.count),
      itemStyle: { color: '#409eff' }
    }]
  })

  window.addEventListener('resize', () => chart.resize())
}

const initUtilizationChart = async () => {
  const data = await request.get('/stats/machine-utilization')
  await nextTick()

  const chart = echarts.init(utilizationChartRef.value)
  chart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: { type: 'value', max: 100 },
    yAxis: {
      type: 'category',
      data: data.slice(0, 10).map(d => d.name).reverse()
    },
    series: [{
      name: '利用率',
      type: 'bar',
      data: data.slice(0, 10).map(d => d.utilization_rate).reverse(),
      itemStyle: {
        color: (params) => {
          const rate = params.value
          if (rate >= 80) return '#67c23a'
          if (rate >= 50) return '#e6a23c'
          return '#f56c6c'
        }
      },
      label: { show: true, position: 'right', formatter: '{c}%' }
    }]
  })

  window.addEventListener('resize', () => chart.resize())
}

const initTagsChart = async () => {
  const data = await request.get('/stats/feedback-tags')
  await nextTick()

  const chart = echarts.init(tagsChartRef.value)
  chart.setOption({
    tooltip: { trigger: 'item' },
    series: [{
      type: 'pie',
      radius: ['40%', '70%'],
      avoidLabelOverlap: false,
      itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
      label: { show: true },
      data: data.slice(0, 10)
    }]
  })

  window.addEventListener('resize', () => chart.resize())
}

const loadMaintenanceList = async () => {
  maintenanceList.value = await request.get('/stats/maintenance-list')
}

const loadFrequentDisable = async () => {
  frequentDisable.value = await request.get('/stats/frequent-disable')
}

const loadTestRunFailed = async () => {
  testRunFailed.value = await request.get('/stats/test-runs-failed')
}

onMounted(() => {
  loadOverview()
  initTrendChart()
  initUtilizationChart()
  initTagsChart()
  loadMaintenanceList()
  loadFrequentDisable()
  loadTestRunFailed()
})
</script>
