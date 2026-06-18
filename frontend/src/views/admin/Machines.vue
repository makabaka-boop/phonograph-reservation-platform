<template>
  <div>
    <div class="page-header">
      <span class="page-title">机器管理</span>
      <el-button type="primary" @click="handleAdd">新增机器</el-button>
    </div>

    <el-table :data="machines" border style="width: 100%;">
      <el-table-column prop="id" label="ID" width="80" />
      <el-table-column prop="name" label="机器名称" min-width="150" />
      <el-table-column prop="model" label="型号" />
      <el-table-column prop="serial_number" label="序列号" />
      <el-table-column prop="status" label="状态" width="100">
        <template #default="{ row }">
          <span :class="['status-tag', 'status-' + row.status]">{{ statusText[row.status] }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="maintenance_cycle_days" label="维护周期(天)" width="120" />
      <el-table-column prop="last_maintenance_date" label="上次维护" width="180" />
      <el-table-column label="操作" width="200">
        <template #default="{ row }">
          <div class="table-actions">
            <el-button size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button size="small" type="danger" @click="handleDelete(row)">删除</el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="500px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="机器名称">
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="型号">
          <el-input v-model="form.model" />
        </el-form-item>
        <el-form-item label="序列号">
          <el-input v-model="form.serial_number" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status">
            <el-option label="可用" value="available" />
            <el-option label="已预约" value="booked" />
            <el-option label="体验中" value="in_use" />
            <el-option label="待维护" value="pending_maintenance" />
            <el-option label="停用中" value="disabled" />
            <el-option label="恢复可用" value="recovering" />
          </el-select>
        </el-form-item>
        <el-form-item label="维护周期(天)">
          <el-input-number v-model="form.maintenance_cycle_days" :min="1" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" />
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
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '../../utils/request'

const statusText = {
  available: '可用',
  booked: '已预约',
  in_use: '体验中',
  pending_maintenance: '待维护',
  disabled: '停用中',
  recovering: '恢复中'
}

const machines = ref([])
const dialogVisible = ref(false)
const dialogTitle = ref('新增机器')
const editingId = ref(null)
const form = ref({
  name: '',
  model: '',
  serial_number: '',
  status: 'available',
  maintenance_cycle_days: 30,
  description: ''
})

const loadMachines = async () => {
  machines.value = await request.get('/admin/machines')
}

const handleAdd = () => {
  dialogTitle.value = '新增机器'
  editingId.value = null
  form.value = {
    name: '',
    model: '',
    serial_number: '',
    status: 'available',
    maintenance_cycle_days: 30,
    description: ''
  }
  dialogVisible.value = true
}

const handleEdit = (row) => {
  dialogTitle.value = '编辑机器'
  editingId.value = row.id
  form.value = { ...row }
  dialogVisible.value = true
}

const handleSave = async () => {
  try {
    if (editingId.value) {
      await request.put(`/admin/machines/${editingId.value}`, form.value)
      ElMessage.success('更新成功')
    } else {
      await request.post('/admin/machines', form.value)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    loadMachines()
  } catch (error) {
    console.error(error)
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm('确定要删除这台机器吗？', '提示', { type: 'warning' })
    await request.delete(`/admin/machines/${row.id}`)
    ElMessage.success('删除成功')
    loadMachines()
  } catch (error) {
    if (error !== 'cancel') {
      console.error(error)
    }
  }
}

onMounted(() => {
  loadMachines()
})
</script>
