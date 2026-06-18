<template>
  <div>
    <div class="page-header">
      <span class="page-title">预约规则</span>
    </div>

    <el-table :data="rules" border style="width: 100%;">
      <el-table-column prop="rule_key" label="规则键" width="200" />
      <el-table-column prop="rule_value" label="规则值" />
      <el-table-column prop="description" label="说明" min-width="200" />
      <el-table-column prop="updated_at" label="更新时间" width="180" />
      <el-table-column label="操作" width="100">
        <template #default="{ row }">
          <el-button size="small" @click="handleEdit(row)">编辑</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialogVisible" title="编辑规则" width="500px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="规则键">
          <el-input v-model="form.rule_key" disabled />
        </el-form-item>
        <el-form-item label="规则值">
          <el-input v-model="form.rule_value" />
        </el-form-item>
        <el-form-item label="说明">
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
import { ElMessage } from 'element-plus'
import request from '../../utils/request'

const rules = ref([])
const dialogVisible = ref(false)
const form = ref({
  rule_key: '',
  rule_value: '',
  description: ''
})

const loadRules = async () => {
  const data = await request.get('/admin/rules')
  if (data.length === 0) {
    rules.value = [
      { rule_key: 'max_appointments_per_day', rule_value: '5', description: '每人每天最大预约次数' },
      { rule_key: 'appointment_advance_days', rule_value: '7', description: '可提前预约天数' },
      { rule_key: 'cancel_deadline_hours', rule_value: '24', description: '取消预约截止时间(小时)' },
      { rule_key: 'max_visitors_per_slot', rule_value: '4', description: '每时段最大访客数' },
      { rule_key: 'frequent_disable_threshold', rule_value: '3', description: '频繁停用次数阈值' },
      { rule_key: 'test_run_failed_threshold', rule_value: '3', description: '试转失败次数阈值' }
    ]
  } else {
    rules.value = data
  }
}

const handleEdit = (row) => {
  form.value = { ...row }
  dialogVisible.value = true
}

const handleSave = async () => {
  try {
    await request.put(`/admin/rules/${form.value.rule_key}`, form.value)
    ElMessage.success('更新成功')
    dialogVisible.value = false
    loadRules()
  } catch (error) {
    console.error(error)
  }
}

onMounted(() => {
  loadRules()
})
</script>
