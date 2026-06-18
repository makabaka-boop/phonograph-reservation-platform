<template>
  <div>
    <div class="page-header">
      <span class="page-title">时段管理</span>
      <el-button type="primary" @click="handleBatchAdd">批量创建时段</el-button>
    </div>

    <el-card style="margin-bottom: 20px;">
      <el-form :inline="true" :model="filterForm">
        <el-form-item label="机器">
          <el-select v-model="filterForm.machine_id" clearable style="width: 200px;">
            <el-option v-for="m in machines" :key="m.id" :label="m.name" :value="m.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="日期">
          <el-date-picker v-model="filterForm.date" type="date" value-format="YYYY-MM-DD" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="loadSlots">查询</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-table :data="slots" border style="width: 100%;">
      <el-table-column prop="id" label="ID" width="80" />
      <el-table-column prop="machine_name" label="机器名称" />
      <el-table-column prop="date" label="日期" width="120" />
      <el-table-column prop="start_time" label="开始时间" width="100" />
      <el-table-column prop="end_time" label="结束时间" width="100" />
      <el-table-column prop="is_active" label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.is_active ? 'success' : 'info'">{{ row.is_active ? '启用' : '禁用' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="100">
        <template #default="{ row }">
          <el-button size="small" type="danger" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialogVisible" title="批量创建时段" width="600px">
      <el-form :model="batchForm" label-width="100px">
        <el-form-item label="选择机器">
          <el-select v-model="batchForm.machine_id" style="width: 100%;">
            <el-option v-for="m in machines" :key="m.id" :label="m.name" :value="m.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="日期范围">
          <el-date-picker
            v-model="batchForm.dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
          />
        </el-form-item>
        <el-form-item label="时段列表">
          <div v-for="(slot, index) in batchForm.slots" :key="index" style="display: flex; gap: 10px; margin-bottom: 10px;">
            <el-time-picker v-model="slot.start_time" format="HH:mm" value-format="HH:mm" />
            <span>-</span>
            <el-time-picker v-model="slot.end_time" format="HH:mm" value-format="HH:mm" />
            <el-button type="danger" size="small" @click="batchForm.slots.splice(index, 1)">删除</el-button>
          </div>
          <el-button type="primary" size="small" @click="batchForm.slots.push({ start_time: '09:00', end_time: '10:00' })">添加时段</el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleBatchSave">确定创建</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '../../utils/request'

const machines = ref([])
const slots = ref([])
const filterForm = ref({
  machine_id: '',
  date: ''
})
const dialogVisible = ref(false)
const batchForm = ref({
  machine_id: null,
  dateRange: [],
  slots: [{ start_time: '09:00', end_time: '10:00' }]
})

const loadMachines = async () => {
  machines.value = await request.get('/stats/machines')
}

const loadSlots = async () => {
  const params = {}
  if (filterForm.value.machine_id) params.machine_id = filterForm.value.machine_id
  if (filterForm.value.date) params.date = filterForm.value.date
  slots.value = await request.get('/admin/time-slots', { params })
}

const handleBatchAdd = () => {
  batchForm.value = {
    machine_id: machines.value[0]?.id || null,
    dateRange: [],
    slots: [{ start_time: '09:00', end_time: '10:00' }]
  }
  dialogVisible.value = true
}

const handleBatchSave = async () => {
  try {
    const [start_date, end_date] = batchForm.value.dateRange
    await request.post('/admin/time-slots/batch', {
      machine_id: batchForm.value.machine_id,
      start_date,
      end_date,
      slots: batchForm.value.slots
    })
    ElMessage.success('批量创建成功')
    dialogVisible.value = false
    loadSlots()
  } catch (error) {
    console.error(error)
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm('确定要删除这个时段吗？', '提示', { type: 'warning' })
    await request.delete(`/admin/time-slots/${row.id}`)
    ElMessage.success('删除成功')
    loadSlots()
  } catch (error) {
    if (error !== 'cancel') {
      console.error(error)
    }
  }
}

onMounted(() => {
  loadMachines()
  loadSlots()
})
</script>
