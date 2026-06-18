<template>
  <div>
    <div class="page-header">
      <span class="page-title">试转记录</span>
    </div>

    <el-row :gutter="20" style="margin-bottom: 20px;">
      <el-col :span="24">
        <el-card>
          <template #header>
            <span style="color: #f56c6c; font-weight: bold;">⚠️ 试转失败集中的机器（近7天失败≥3次）</span>
          </template>
          <el-table :data="failedRecords" border style="width: 100%;" :empty-text="暂无数据">
            <el-table-column prop="name" label="机器名称" />
            <el-table-column prop="model" label="型号" />
            <el-table-column prop="failed_count" label="失败次数" width="120">
              <template #default="{ row }">
                <el-tag type="danger" size="large">{{ row.failed_count }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="notes" label="备注" min-width="200" />
          </el-table>
        </el-card>
      </el-col>
    </el-row>

    <el-card style="margin-bottom: 20px;">
      <el-form :inline="true" :model="filterForm">
        <el-form-item label="机器">
          <el-select v-model="filterForm.machine_id" clearable style="width: 200px;">
            <el-option v-for="m in machines" :key="m.id" :label="m.name" :value="m.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="日期范围">
          <el-date-picker
            v-model="filterForm.dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="loadRecords">查询</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-table :data="testRunRecords" border style="width: 100%;">
      <el-table-column prop="id" label="ID" width="80" />
      <el-table-column prop="machine_name" label="机器" />
      <el-table-column prop="result" label="结果" width="100">
        <template #default="{ row }">
          <el-tag :type="row.result === 'success' ? 'success' : 'danger'">
            {{ row.result === 'success' ? '成功' : '失败' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="notes" label="备注" min-width="200" />
      <el-table-column prop="repairer_name" label="修护员" width="100" />
      <el-table-column prop="created_at" label="时间" width="180" />
    </el-table>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import request from '../../utils/request'

const machines = ref([])
const failedRecords = ref([])
const testRunRecords = ref([])
const filterForm = ref({
  machine_id: '',
  dateRange: []
})

const loadMachines = async () => {
  machines.value = await request.get('/stats/machines')
}

const loadFailedRecords = async () => {
  failedRecords.value = await request.get('/stats/test-runs-failed')
}

const loadRecords = async () => {
  const params = { type: 'test_run' }
  if (filterForm.value.machine_id) params.machine_id = filterForm.value.machine_id
  if (filterForm.value.dateRange?.length) {
    params.date_from = filterForm.value.dateRange[0]
    params.date_to = filterForm.value.dateRange[1]
  }
  testRunRecords.value = await request.get('/repair/maintenance', { params })
}

onMounted(() => {
  loadMachines()
  loadFailedRecords()
  loadRecords()
})
</script>
