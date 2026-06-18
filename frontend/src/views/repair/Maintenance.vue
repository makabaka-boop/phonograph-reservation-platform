<template>
  <div>
    <div class="page-header">
      <span class="page-title">维护记录</span>
      <el-button type="primary" @click="handleAdd">新增维护</el-button>
    </div>

    <el-row :gutter="20" style="margin-bottom: 20px;">
      <el-col :span="24">
        <el-card>
          <template #header>
            <span style="color: #f56c6c; font-weight: bold;">⚠️ 需要维护的机器</span>
          </template>
          <el-table :data="needMaintenance" border style="width: 100%;">
            <el-table-column prop="name" label="机器名称" min-width="150" />
            <el-table-column prop="model" label="型号" />
            <el-table-column prop="status" label="当前状态" width="120">
              <template #default="{ row }">
                <span :class="['status-tag', 'status-' + row.status]">{{ statusText[row.status] }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="last_maintenance_date" label="上次维护" width="180" />
            <el-table-column prop="days_since_maintenance" label="超期天数" width="100">
              <template #default="{ row }">
                {{ row.days_since_maintenance ? Math.round(row.days_since_maintenance) + '天' : '-' }}
              </template>
            </el-table-column>
            <el-table-column label="操作" width="100">
              <template #default="{ row }">
                <el-button size="small" type="primary" @click="quickMaintenance(row)">维护</el-button>
              </template>
            </el-table-column>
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
        <el-form-item label="类型">
          <el-select v-model="filterForm.type" clearable style="width: 150px;">
            <el-option label="试转" value="test_run" />
            <el-option label="上油" value="oil" />
            <el-option label="停机" value="shutdown" />
            <el-option label="复检" value="recheck" />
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

    <el-table :data="records" border style="width: 100%;">
      <el-table-column prop="id" label="ID" width="80" />
      <el-table-column prop="machine_name" label="机器" />
      <el-table-column prop="type" label="类型" width="100">
        <template #default="{ row }">
          <el-tag>{{ typeText[row.type] }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="result" label="结果" width="100">
        <template #default="{ row }">
          <el-tag :type="resultType[row.result]">{{ resultText[row.result] }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="notes" label="备注" min-width="200" />
      <el-table-column prop="repairer_name" label="修护员" width="100" />
      <el-table-column prop="created_at" label="时间" width="180" />
    </el-table>

    <el-dialog v-model="dialogVisible" title="新增维护记录" width="500px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="选择机器">
          <el-select v-model="form.machine_id" style="width: 100%;">
            <el-option v-for="m in machines" :key="m.id" :label="m.name" :value="m.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="维护类型">
          <el-radio-group v-model="form.type">
            <el-radio value="test_run">试转</el-radio>
            <el-radio value="oil">上油</el-radio>
            <el-radio value="shutdown">停机</el-radio>
            <el-radio value="recheck">复检</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="结果">
          <el-radio-group v-model="form.result">
            <el-radio value="success">成功</el-radio>
            <el-radio value="failed">失败</el-radio>
            <el-radio value="pending">进行中</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.notes" type="textarea" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSave">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import request from '../../utils/request'

const statusText = {
  available: '可用',
  booked: '已预约',
  in_use: '体验中',
  pending_maintenance: '待维护',
  disabled: '停用中',
  recovering: '恢复中'
}

const typeText = {
  test_run: '试转',
  oil: '上油',
  shutdown: '停机',
  recheck: '复检'
}

const resultText = {
  success: '成功',
  failed: '失败',
  pending: '进行中'
}

const resultType = {
  success: 'success',
  failed: 'danger',
  pending: 'warning'
}

const machines = ref([])
const needMaintenance = ref([])
const records = ref([])
const filterForm = ref({
  machine_id: '',
  type: '',
  dateRange: []
})
const dialogVisible = ref(false)
const form = ref({
  machine_id: null,
  type: 'test_run',
  result: 'success',
  notes: ''
})

const loadMachines = async () => {
  machines.value = await request.get('/stats/machines')
}

const loadNeedMaintenance = async () => {
  needMaintenance.value = await request.get('/repair/machines/need-maintenance')
}

const loadRecords = async () => {
  const params = {}
  if (filterForm.value.machine_id) params.machine_id = filterForm.value.machine_id
  if (filterForm.value.type) params.type = filterForm.value.type
  if (filterForm.value.dateRange?.length) {
    params.date_from = filterForm.value.dateRange[0]
    params.date_to = filterForm.value.dateRange[1]
  }
  records.value = await request.get('/repair/maintenance', { params })
}

const handleAdd = () => {
  form.value = {
    machine_id: machines.value[0]?.id || null,
    type: 'test_run',
    result: 'success',
    notes: ''
  }
  dialogVisible.value = true
}

const quickMaintenance = (row) => {
  form.value = {
    machine_id: row.id,
    type: 'oil',
    result: 'success',
    notes: ''
  }
  dialogVisible.value = true
}

const handleSave = async () => {
  try {
    await request.post('/repair/maintenance', form.value)
    ElMessage.success('记录成功')
    dialogVisible.value = false
    loadRecords()
    loadNeedMaintenance()
  } catch (error) {
    console.error(error)
  }
}

onMounted(() => {
  loadMachines()
  loadNeedMaintenance()
  loadRecords()
})
</script>
