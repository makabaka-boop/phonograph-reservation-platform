<template>
  <div>
    <div class="page-header">
      <span class="page-title">观众反馈</span>
      <el-button type="primary" @click="handleAdd">新增反馈</el-button>
    </div>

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
          <el-button type="primary" @click="loadFeedback">查询</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-table :data="feedbackList" border style="width: 100%;">
      <el-table-column prop="id" label="ID" width="80" />
      <el-table-column prop="machine_name" label="机器" />
      <el-table-column prop="visitor_name" label="访客" />
      <el-table-column prop="rating" label="评分" width="120">
        <template #default="{ row }">
          <el-rate v-model="row.rating" disabled show-score />
        </template>
      </el-table-column>
      <el-table-column prop="tags" label="标签" min-width="150">
        <template #default="{ row }">
          <el-tag v-for="tag in (row.tags || '').split(',')" :key="tag" size="small" style="margin-right: 5px;">
            {{ tag }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="comment" label="评论" min-width="200" />
      <el-table-column prop="guide_name" label="记录人" width="100" />
      <el-table-column prop="created_at" label="时间" width="180" />
    </el-table>

    <el-dialog v-model="dialogVisible" title="新增反馈" width="500px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="选择机器">
          <el-select v-model="form.machine_id" style="width: 100%;">
            <el-option v-for="m in machines" :key="m.id" :label="m.name" :value="m.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="访客姓名">
          <el-input v-model="form.visitor_name" />
        </el-form-item>
        <el-form-item label="评分">
          <el-rate v-model="form.rating" show-score />
        </el-form-item>
        <el-form-item label="标签">
          <el-select v-model="selectedTags" multiple style="width: 100%;" @change="updateTags">
            <el-option label="音质好" value="音质好" />
            <el-option label="体验佳" value="体验佳" />
            <el-option label="服务好" value="服务好" />
            <el-option label="有收获" value="有收获" />
            <el-option label="音质差" value="音质差" />
            <el-option label="操作难" value="操作难" />
            <el-option label="等待久" value="等待久" />
          </el-select>
        </el-form-item>
        <el-form-item label="评论">
          <el-input v-model="form.comment" type="textarea" />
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

const machines = ref([])
const feedbackList = ref([])
const filterForm = ref({
  machine_id: '',
  dateRange: []
})
const dialogVisible = ref(false)
const selectedTags = ref([])
const form = ref({
  machine_id: null,
  visitor_name: '',
  rating: 5,
  tags: '',
  comment: ''
})

const loadMachines = async () => {
  machines.value = await request.get('/stats/machines')
}

const loadFeedback = async () => {
  const params = {}
  if (filterForm.value.machine_id) params.machine_id = filterForm.value.machine_id
  if (filterForm.value.dateRange?.length) {
    params.date_from = filterForm.value.dateRange[0]
    params.date_to = filterForm.value.dateRange[1]
  }
  feedbackList.value = await request.get('/guide/feedback', { params })
}

const handleAdd = () => {
  selectedTags.value = []
  form.value = {
    machine_id: machines.value[0]?.id || null,
    visitor_name: '',
    rating: 5,
    tags: '',
    comment: ''
  }
  dialogVisible.value = true
}

const updateTags = () => {
  form.value.tags = selectedTags.value.join(',')
}

const handleSave = async () => {
  try {
    await request.post('/guide/feedback', form.value)
    ElMessage.success('提交成功')
    dialogVisible.value = false
    loadFeedback()
  } catch (error) {
    console.error(error)
  }
}

onMounted(() => {
  loadMachines()
  loadFeedback()
})
</script>
