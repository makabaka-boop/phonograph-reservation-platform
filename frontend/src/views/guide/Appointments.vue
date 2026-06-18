<template>
  <div>
    <div class="page-header">
      <span class="page-title">预约管理</span>
      <el-button type="primary" @click="handleAdd">新增预约</el-button>
    </div>

    <el-card v-if="disabledMachines.length > 0" style="margin-bottom: 20px; border-color: #f56c6c;">
      <template #header>
        <span style="color: #f56c6c; font-weight: bold;">⚠️ 已停用机器</span>
      </template>
      <el-table :data="disabledMachines" border style="width: 100%;">
        <el-table-column prop="name" label="机器名称" />
        <el-table-column prop="model" label="型号" />
        <el-table-column prop="description" label="描述" min-width="200" />
        <el-table-column label="操作" width="120">
          <template #default="{ row }">
            <el-button size="small" type="success" @click="handleEnable(row)">恢复可用</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-card style="margin-bottom: 20px;">
      <el-form :inline="true" :model="filterForm">
        <el-form-item label="日期">
          <el-date-picker v-model="filterForm.date" type="date" value-format="YYYY-MM-DD" />
        </el-form-item>
        <el-form-item label="机器">
          <el-select v-model="filterForm.machine_id" clearable style="width: 200px;">
            <el-option v-for="m in machines" :key="m.id" :label="m.name" :value="m.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="filterForm.status" clearable style="width: 150px;">
            <el-option label="已预约" value="booked" />
            <el-option label="已到场" value="checked_in" />
            <el-option label="已完成" value="completed" />
            <el-option label="已取消" value="cancelled" />
            <el-option label="未到场" value="no_show" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="loadAppointments">查询</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-table :data="appointments" border style="width: 100%;">
      <el-table-column prop="id" label="ID" width="80" />
      <el-table-column prop="machine_name" label="机器" />
      <el-table-column prop="date" label="日期" width="120" />
      <el-table-column label="时段" width="120">
        <template #default="{ row }">
          {{ row.start_time }} - {{ row.end_time }}
        </template>
      </el-table-column>
      <el-table-column prop="visitor_name" label="访客姓名" />
      <el-table-column prop="visitor_phone" label="联系电话" />
      <el-table-column prop="visitor_count" label="人数" width="80" />
      <el-table-column prop="status" label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="getStatusType(row.status)">{{ statusText[row.status] }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="取消原因" min-width="150" show-overflow-tooltip>
        <template #default="{ row }">
          {{ row.cancel_reason || '-' }}
        </template>
      </el-table-column>
      <el-table-column label="操作" width="350">
        <template #default="{ row }">
          <div class="table-actions">
            <el-button v-if="row.status === 'booked'" size="small" type="success" @click="handleCheckin(row)">到场登记</el-button>
            <el-button v-if="row.status === 'checked_in'" size="small" type="primary" @click="handleComplete(row)">完成体验</el-button>
            <el-button v-if="row.status === 'booked'" size="small" type="warning" @click="handleCancel(row)">取消预约</el-button>
            <el-button v-if="row.status === 'booked'" size="small" type="danger" @click="handleNoShow(row)">未到场</el-button>
            <el-button size="small" @click="handleDetail(row)">详情</el-button>
            <el-button size="small" @click="handleDisable(row)">停用机器</el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="addDialogVisible" title="新增预约" width="500px">
      <el-form :model="appointmentForm" label-width="100px">
        <el-form-item label="选择机器">
          <el-select v-model="appointmentForm.machine_id" style="width: 100%;" @change="loadAvailableSlots">
            <el-option v-for="m in machines" :key="m.id" :label="m.name" :value="m.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="选择日期">
          <el-date-picker v-model="appointmentForm.date" type="date" value-format="YYYY-MM-DD" style="width: 100%;" @change="loadAvailableSlots" />
        </el-form-item>
        <el-form-item label="选择时段">
          <el-select v-model="appointmentForm.time_slot_id" style="width: 100%;">
            <el-option v-for="s in availableSlots" :key="s.id" :label="s.start_time + ' - ' + s.end_time" :value="s.id" :disabled="s.is_booked" />
          </el-select>
        </el-form-item>
        <el-form-item label="访客姓名">
          <el-input v-model="appointmentForm.visitor_name" />
        </el-form-item>
        <el-form-item label="联系电话">
          <el-input v-model="appointmentForm.visitor_phone" />
        </el-form-item>
        <el-form-item label="访客人数">
          <el-input-number v-model="appointmentForm.visitor_count" :min="1" :max="10" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSaveAppointment">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="completeDialogVisible" title="完成体验" width="500px">
      <el-form :model="completeForm" label-width="100px">
        <el-form-item label="试听片段">
          <el-input v-model="completeForm.audio_clip" type="textarea" placeholder="请输入试听片段描述或音频链接" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="completeDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSaveComplete">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="disableDialogVisible" title="临时停用机器" width="500px">
      <el-form :model="disableForm" label-width="100px">
        <el-form-item label="停用原因">
          <el-input v-model="disableForm.reason" type="textarea" placeholder="请输入停用原因" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="disableDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSaveDisable">确定停用</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="cancelDialogVisible" title="取消预约" width="500px">
      <el-form :model="cancelForm" label-width="100px">
        <el-form-item label="取消原因" required>
          <el-input v-model="cancelForm.cancel_reason" type="textarea" placeholder="请输入取消原因" :rows="4" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="cancelDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSaveCancel">确定取消</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="detailDialogVisible" title="预约详情" width="600px">
      <el-descriptions :column="2" border v-if="currentAppointment">
        <el-descriptions-item label="预约ID">{{ currentAppointment.id }}</el-descriptions-item>
        <el-descriptions-item label="机器">{{ currentAppointment.machine_name }}</el-descriptions-item>
        <el-descriptions-item label="日期">{{ currentAppointment.date }}</el-descriptions-item>
        <el-descriptions-item label="时段">{{ currentAppointment.start_time }} - {{ currentAppointment.end_time }}</el-descriptions-item>
        <el-descriptions-item label="访客姓名">{{ currentAppointment.visitor_name }}</el-descriptions-item>
        <el-descriptions-item label="联系电话">{{ currentAppointment.visitor_phone || '-' }}</el-descriptions-item>
        <el-descriptions-item label="人数">{{ currentAppointment.visitor_count }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="getStatusType(currentAppointment.status)">{{ statusText[currentAppointment.status] }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="讲解员">{{ currentAppointment.guide_name || '-' }}</el-descriptions-item>
        <el-descriptions-item label="预约时间">{{ currentAppointment.created_at }}</el-descriptions-item>
        <el-descriptions-item label="取消原因" v-if="currentAppointment.cancel_reason" :span="2">{{ currentAppointment.cancel_reason }}</el-descriptions-item>
        <el-descriptions-item label="取消时间" v-if="currentAppointment.cancelled_at">{{ currentAppointment.cancelled_at }}</el-descriptions-item>
        <el-descriptions-item label="未到场时间" v-if="currentAppointment.no_show_at">{{ currentAppointment.no_show_at }}</el-descriptions-item>
        <el-descriptions-item label="到场时间" v-if="currentAppointment.checked_in_at">{{ currentAppointment.checked_in_at }}</el-descriptions-item>
        <el-descriptions-item label="试听片段" v-if="currentAppointment.audio_clip" :span="2">{{ currentAppointment.audio_clip }}</el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button type="primary" @click="detailDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import request from '../../utils/request'

const statusText = {
  booked: '已预约',
  checked_in: '已到场',
  completed: '已完成',
  cancelled: '已取消',
  no_show: '未到场'
}

const getStatusType = (status) => {
  const types = {
    booked: 'warning',
    checked_in: 'primary',
    completed: 'success',
    cancelled: 'info',
    no_show: 'danger'
  }
  return types[status] || 'info'
}

const getLocalDateStr = () => {
  const d = new Date()
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const machines = ref([])
const appointments = ref([])
const availableSlots = ref([])
const disabledMachines = ref([])
const filterForm = ref({
  date: getLocalDateStr(),
  machine_id: '',
  status: ''
})
const addDialogVisible = ref(false)
const completeDialogVisible = ref(false)
const disableDialogVisible = ref(false)
const cancelDialogVisible = ref(false)
const detailDialogVisible = ref(false)
const currentAppointment = ref(null)

const appointmentForm = ref({
  machine_id: null,
  date: '',
  time_slot_id: null,
  visitor_name: '',
  visitor_phone: '',
  visitor_count: 1
})

const completeForm = ref({ audio_clip: '' })
const disableForm = ref({ reason: '' })
const cancelForm = ref({ cancel_reason: '' })

const loadMachines = async () => {
  machines.value = await request.get('/stats/machines')
  disabledMachines.value = machines.value.filter(m => m.status === 'disabled')
}

const loadAppointments = async () => {
  const params = {}
  if (filterForm.value.date) params.date = filterForm.value.date
  if (filterForm.value.machine_id) params.machine_id = filterForm.value.machine_id
  if (filterForm.value.status) params.status = filterForm.value.status
  appointments.value = await request.get('/guide/appointments', { params })
}

const loadAvailableSlots = async () => {
  if (appointmentForm.value.machine_id && appointmentForm.value.date) {
    availableSlots.value = await request.get('/stats/time-slots/available', {
      params: {
        machine_id: appointmentForm.value.machine_id,
        date: appointmentForm.value.date
      }
    })
  }
}

const handleAdd = () => {
  appointmentForm.value = {
    machine_id: machines.value[0]?.id || null,
    date: getLocalDateStr(),
    time_slot_id: null,
    visitor_name: '',
    visitor_phone: '',
    visitor_count: 1
  }
  availableSlots.value = []
  addDialogVisible.value = true
  loadAvailableSlots()
}

const handleSaveAppointment = async () => {
  try {
    await request.post('/guide/appointments', appointmentForm.value)
    ElMessage.success('预约成功')
    addDialogVisible.value = false
    loadAppointments()
  } catch (error) {
    console.error(error)
  }
}

const handleCheckin = async (row) => {
  try {
    await request.put(`/guide/appointments/${row.id}/checkin`)
    ElMessage.success('到场登记成功')
    loadAppointments()
  } catch (error) {
    console.error(error)
  }
}

const handleComplete = (row) => {
  currentAppointment.value = row
  completeForm.value = { audio_clip: '' }
  completeDialogVisible.value = true
}

const handleSaveComplete = async () => {
  try {
    await request.put(`/guide/appointments/${currentAppointment.value.id}/complete`, completeForm.value)
    ElMessage.success('体验完成')
    completeDialogVisible.value = false
    loadAppointments()
  } catch (error) {
    console.error(error)
  }
}

const handleDisable = (row) => {
  currentAppointment.value = row
  disableForm.value = { reason: '' }
  disableDialogVisible.value = true
}

const handleSaveDisable = async () => {
  try {
    await request.post(`/guide/machines/${currentAppointment.value.machine_id}/disable`, disableForm.value)
    ElMessage.success('机器已停用')
    disableDialogVisible.value = false
    loadAppointments()
    loadMachines()
  } catch (error) {
    console.error(error)
  }
}

const handleEnable = async (row) => {
  try {
    await request.post(`/guide/machines/${row.id}/enable`)
    ElMessage.success('机器已恢复可用')
    loadMachines()
    loadAppointments()
  } catch (error) {
    console.error(error)
  }
}

const handleCancel = (row) => {
  currentAppointment.value = row
  cancelForm.value = { cancel_reason: '' }
  cancelDialogVisible.value = true
}

const handleSaveCancel = async () => {
  try {
    if (!cancelForm.value.cancel_reason || !cancelForm.value.cancel_reason.trim()) {
      ElMessage.warning('请填写取消原因')
      return
    }
    await request.put(`/guide/appointments/${currentAppointment.value.id}/cancel`, cancelForm.value)
    ElMessage.success('预约已取消')
    cancelDialogVisible.value = false
    loadAppointments()
    loadMachines()
  } catch (error) {
    console.error(error)
  }
}

const handleNoShow = async (row) => {
  try {
    await request.put(`/guide/appointments/${row.id}/no-show`)
    ElMessage.success('已标记为未到场')
    loadAppointments()
    loadMachines()
  } catch (error) {
    console.error(error)
  }
}

const handleDetail = (row) => {
  currentAppointment.value = row
  detailDialogVisible.value = true
}

onMounted(() => {
  loadMachines()
  loadAppointments()
})
</script>
