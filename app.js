(() => {
  'use strict'

  const STORAGE_KEY = 'yunliu_logistics_records_v2'
  const LEGACY_STORAGE_KEY = 'yunliu_logistics_records_v1'
  const statusOptions = ['全部', '待调度', '运输中', '已完成']
  let state
  let activePage = 'overview'
  let orderFilter = '全部'
  let resourceTab = 'drivers'
  let toastTimer

  const $ = (selector, root = document) => root.querySelector(selector)
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char])

  function dateOffset(offset) {
    const date = new Date()
    date.setDate(date.getDate() + offset)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }

  function createInitialState() {
    return { orders: [], drivers: [], vehicles: [] }
  }

  function isValidState(value) {
    if (!value || !Array.isArray(value.orders) || !Array.isArray(value.drivers) || !Array.isArray(value.vehicles)) return false
    const validStatus = (item) => ['空闲', '运输中'].includes(item.status)
    return value.orders.every((item) =>
      item && ['id', 'orderNo', 'customer', 'pickup', 'destination', 'cargo', 'weight', 'due'].every((key) => typeof item[key] === 'string') &&
      ['待调度', '运输中', '已完成'].includes(item.status) && typeof item.driverId === 'string' && typeof item.vehicleId === 'string'
    ) && value.drivers.every((item) =>
      item && ['id', 'name', 'phone'].every((key) => typeof item[key] === 'string') && validStatus(item)
    ) && value.vehicles.every((item) =>
      item && ['id', 'plate', 'type', 'capacity'].every((key) => typeof item[key] === 'string') && validStatus(item)
    )
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
      return true
    } catch (error) {
      console.error('Could not save logistics records:', error)
      showToast('保存失败：浏览器存储空间可能已满')
      return false
    }
  }

  function loadState() {
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY)
      const saved = localStorage.getItem(STORAGE_KEY)
      if (!saved) {
        state = createInitialState()
        persist()
        return
      }
      const parsed = JSON.parse(saved)
      if (!isValidState(parsed)) throw new Error('保存的数据格式无效')
      state = parsed
    } catch (error) {
      console.error('Could not load logistics records:', error)
      state = createInitialState()
      showToast('无法读取保存记录，已载入演示数据')
    }
  }

  function showToast(message) {
    const toast = $('#toast')
    toast.textContent = message
    toast.classList.add('visible')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 2600)
  }

  function setPage(page) {
    activePage = page
    const labels = { overview: '调度总览', orders: '订单管理', resources: '司机车辆' }
    $$('.page-content').forEach((section) => { section.hidden = section.id !== `${page}-page` })
    $$('.nav-item').forEach((button) => button.classList.toggle('active', button.dataset.page === page))
    $('#breadcrumb-current').textContent = labels[page]
    render()
  }

  function statusBadge(status) {
    const className = status === '待调度' ? 'pending' : status === '运输中' ? 'transit' : 'complete'
    return `<span class="badge badge-${className}">${status}</span>`
  }

  function renderOverview() {
    const pending = state.orders.filter((order) => order.status === '待调度')
    const transit = state.orders.filter((order) => order.status === '运输中')
    const freeDrivers = state.drivers.filter((driver) => driver.status === '空闲')
    const freeVehicles = state.vehicles.filter((vehicle) => vehicle.status === '空闲')
    $('#stat-orders').textContent = state.orders.length
    $('#stat-pending').textContent = pending.length
    $('#stat-transit').textContent = transit.length
    $('#stat-capacity').innerHTML = `${freeDrivers.length}<small> 司机 · ${freeVehicles.length} 车辆</small>`
    $('#pending-nav-count').textContent = pending.length
    $('#driver-capacity-count').textContent = `${freeDrivers.length} 位`
    $('#vehicle-capacity-count').textContent = `${freeVehicles.length} 辆`

    $('#overview-orders').innerHTML = pending.length ? pending.slice(0, 4).map((order) => `
      <article class="compact-order">
        <div class="compact-top"><span class="order-reference">${escapeHtml(order.orderNo)}</span>${statusBadge(order.status)}</div>
        <div class="compact-route"><strong>${escapeHtml(order.pickup)}</strong><span class="route-arrow">→</span><strong>${escapeHtml(order.destination)}</strong></div>
        <div class="compact-bottom"><span class="compact-meta">${escapeHtml(order.customer)} · ${escapeHtml(order.cargo)}</span><span class="compact-meta">${escapeHtml(order.due)}</span></div>
      </article>`).join('') : '<div class="no-data">太棒了，当前没有待调度订单。</div>'

    $('#overview-drivers').innerHTML = freeDrivers.length ? freeDrivers.slice(0, 4).map((driver) =>
      `<span class="preview-chip"><i class="preview-dot"></i>${escapeHtml(driver.name)}</span>`).join('') : '<span class="compact-meta">暂无空闲司机</span>'
    $('#overview-vehicles').innerHTML = freeVehicles.length ? freeVehicles.slice(0, 4).map((vehicle) =>
      `<span class="preview-chip"><i class="preview-dot"></i>${escapeHtml(vehicle.plate)}</span>`).join('') : '<span class="compact-meta">暂无空闲车辆</span>'

    const recent = [...state.orders].slice(0, 5)
    $('#recent-orders').innerHTML = recent.length ? recent.map((order) => `
      <tr>
        <td><strong>${escapeHtml(order.orderNo)}</strong><div class="table-order-id">${escapeHtml(order.customer)}</div></td>
        <td>${escapeHtml(order.customer)}</td>
        <td class="route-cell">${escapeHtml(order.pickup)}<span>→</span>${escapeHtml(order.destination)}</td>
        <td>${escapeHtml(order.due)}</td><td>${statusBadge(order.status)}</td>
        <td class="table-actions">${order.status === '待调度' ? `<button class="table-action" data-action="dispatch" data-id="${escapeHtml(order.id)}">安排运力</button>` : ''}</td>
      </tr>`).join('') : '<tr><td class="no-data" colspan="6">暂无订单记录</td></tr>'
  }

  function renderOrders() {
    const counts = Object.fromEntries(statusOptions.map((status) => [
      status, status === '全部' ? state.orders.length : state.orders.filter((order) => order.status === status).length
    ]))
    $('#order-filters').innerHTML = statusOptions.map((status) =>
      `<button class="filter-tab ${orderFilter === status ? 'active' : ''}" data-order-filter="${status}">${status} <span>${counts[status]}</span></button>`).join('')

    const search = $('#order-search').value.trim().toLowerCase()
    const orders = state.orders.filter((order) => {
      const matchStatus = orderFilter === '全部' || order.status === orderFilter
      const searchable = `${order.orderNo} ${order.customer} ${order.pickup} ${order.destination}`.toLowerCase()
      return matchStatus && searchable.includes(search)
    })
    $('#orders-table').innerHTML = orders.map((order) => `
      <tr>
        <td><strong>${escapeHtml(order.customer)}</strong><div class="table-order-id">${escapeHtml(order.orderNo)}</div></td>
        <td class="route-cell">${escapeHtml(order.pickup)}<span>→</span>${escapeHtml(order.destination)}</td>
        <td>${escapeHtml(order.cargo)}<div class="table-order-id">${escapeHtml(order.weight)}</div></td>
        <td>${escapeHtml(order.due)}</td><td>${statusBadge(order.status)}</td>
        <td class="table-actions">${order.status === '待调度' ? `<button class="table-action" data-action="dispatch" data-id="${escapeHtml(order.id)}">安排运力</button>` : order.status === '运输中' ? `<button class="table-action complete-action" data-action="complete" data-id="${escapeHtml(order.id)}">标记完成</button>` : '<span class="table-order-id">已完成</span>'}<button class="table-action delete-action" data-action="delete-order" data-id="${escapeHtml(order.id)}">删除</button></td>
      </tr>`).join('')
    $('#orders-total').textContent = `共 ${orders.length} 个订单`
    $('#orders-empty').hidden = orders.length !== 0
    $('.order-management .table-wrap').hidden = orders.length === 0
  }

  function renderResources() {
    const freeDrivers = state.drivers.filter((driver) => driver.status === '空闲').length
    const freeVehicles = state.vehicles.filter((vehicle) => vehicle.status === '空闲').length
    $('#resource-driver-total').textContent = state.drivers.length
    $('#resource-vehicle-total').textContent = state.vehicles.length
    $('#resource-busy-total').textContent = state.drivers.filter((driver) => driver.status === '运输中').length
    $('#resource-driver-free').textContent = `${freeDrivers} 位空闲`
    $('#resource-vehicle-free').textContent = `${freeVehicles} 辆空闲`
    $('#drivers-tab-count').textContent = state.drivers.length
    $('#vehicles-tab-count').textContent = state.vehicles.length
    $('.resource-tabs').innerHTML = `<button class="filter-tab ${resourceTab === 'drivers' ? 'active' : ''}" data-resource-tab="drivers">司机 <span>${state.drivers.length}</span></button><button class="filter-tab ${resourceTab === 'vehicles' ? 'active' : ''}" data-resource-tab="vehicles">车辆 <span>${state.vehicles.length}</span></button>`
    $('#drivers-list').hidden = resourceTab !== 'drivers'
    $('#vehicles-list').hidden = resourceTab !== 'vehicles'
    $('#drivers-list').innerHTML = state.drivers.length ? state.drivers.map((driver) => `
      <article class="resource-card"><span class="resource-avatar">${escapeHtml(driver.name.slice(-1))}</span><div class="resource-details"><div class="resource-name">${escapeHtml(driver.name)}</div><div class="resource-description">${escapeHtml(driver.phone)}</div></div><span class="resource-status ${driver.status === '运输中' ? 'busy' : ''}">${driver.status}</span><button class="resource-delete" data-action="delete-resource" data-kind="drivers" data-id="${escapeHtml(driver.id)}" aria-label="删除司机 ${escapeHtml(driver.name)}">×</button></article>`).join('') : '<div class="empty-inline">暂无司机，点击右上方添加资源。</div>'
    $('#vehicles-list').innerHTML = state.vehicles.length ? state.vehicles.map((vehicle) => `
      <article class="resource-card"><span class="resource-avatar vehicle">▣</span><div class="resource-details"><div class="resource-name">${escapeHtml(vehicle.plate)}</div><div class="resource-description">${escapeHtml(vehicle.type)} · 载重 ${escapeHtml(vehicle.capacity)}</div></div><span class="resource-status ${vehicle.status === '运输中' ? 'busy' : ''}">${vehicle.status}</span><button class="resource-delete" data-action="delete-resource" data-kind="vehicles" data-id="${escapeHtml(vehicle.id)}" aria-label="删除车辆 ${escapeHtml(vehicle.plate)}">×</button></article>`).join('') : '<div class="empty-inline">暂无车辆，点击右上方添加资源。</div>'
  }

  function render() {
    if (activePage === 'overview') renderOverview()
    if (activePage === 'orders') renderOrders()
    if (activePage === 'resources') renderResources()
  }

  function id(prefix) {
    return `${prefix}${Date.now()}${Math.floor(Math.random() * 1000)}`
  }

  function field(label, name, placeholder, type = 'text', value = '') {
    return `<label class="form-field">${label}<input name="${name}" type="${type}" value="${escapeHtml(value)}" placeholder="${placeholder}" required></label>`
  }

  function showRecordModal(kind) {
    const form = $('#modal-form')
    form.dataset.kind = kind
    $('#form-error').textContent = ''
    if (kind === 'order') {
      $('#modal-kicker').textContent = '运输任务'
      $('#modal-title').textContent = '新建订单'
      $('#modal-submit').textContent = '保存订单'
      $('#modal-fields').innerHTML = `
        ${field('客户名称', 'customer', '请输入客户或收货方')}
        <div class="form-row">${field('发货地址', 'pickup', '请输入发货地址')}${field('收货地址', 'destination', '请输入收货地址')}</div>
        <div class="form-row">${field('货物名称', 'cargo', '例如：电子配件')}${field('重量', 'weight', '例如：1.2 吨')}</div>
        ${field('到货日期', 'due', '', 'date', dateOffset(1))}`
    } else {
      $('#modal-kicker').textContent = '运输资源'
      $('#modal-title').textContent = resourceTab === 'drivers' ? '添加司机' : '添加车辆'
      $('#modal-submit').textContent = '保存资源'
      $('#modal-fields').innerHTML = resourceTab === 'drivers'
        ? `${field('司机姓名', 'name', '请输入姓名')}${field('联系电话', 'phone', '请输入 11 位手机号', 'tel')}`
        : `${field('车牌号码', 'plate', '例如：沪A·8K52Q')}${field('车辆类型', 'type', '例如：厢式货车')}${field('载重', 'capacity', '例如：4.2 吨')}`
    }
    $('#modal').showModal()
  }

  function handleRecordSubmit(event) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const values = Object.fromEntries(formData.entries())
    const kind = event.currentTarget.dataset.kind
    const required = kind === 'order' ? ['customer', 'pickup', 'destination', 'cargo', 'weight', 'due'] : resourceTab === 'drivers' ? ['name', 'phone'] : ['plate', 'type', 'capacity']
    if (!required.every((key) => String(values[key] || '').trim())) {
      $('#form-error').textContent = '请完整填写所有信息。'
      return
    }
    if (kind === 'resource' && resourceTab === 'drivers' && !/^1\d{10}$/.test(values.phone.trim())) {
      $('#form-error').textContent = '请输入有效的 11 位手机号。'
      return
    }
    if (kind === 'resource' && resourceTab === 'vehicles' && state.vehicles.some((vehicle) => vehicle.plate.toLowerCase() === values.plate.trim().toLowerCase())) {
      $('#form-error').textContent = '该车牌已登记。'
      return
    }
    if (kind === 'order') {
      const orderNo = `WL${dateOffset(0).replaceAll('-', '')}${String(Date.now()).slice(-6)}`
      state.orders.unshift({ id: id('o'), orderNo, ...Object.fromEntries(required.map((key) => [key, values[key].trim()])), status: '待调度', driverId: '', vehicleId: '' })
      if (!persist()) return
      $('#modal').close()
      render()
      showToast('订单已保存')
    } else if (resourceTab === 'drivers') {
      state.drivers.push({ id: id('d'), name: values.name.trim(), phone: values.phone.trim(), status: '空闲' })
      if (!persist()) return
      $('#modal').close()
      render()
      showToast('司机已保存')
    } else {
      state.vehicles.push({ id: id('v'), plate: values.plate.trim(), type: values.type.trim(), capacity: values.capacity.trim(), status: '空闲' })
      if (!persist()) return
      $('#modal').close()
      render()
      showToast('车辆已保存')
    }
  }

  function showDispatchModal(orderId) {
    const order = state.orders.find((item) => item.id === orderId)
    if (!order) return
    const drivers = state.drivers.filter((driver) => driver.status === '空闲')
    const vehicles = state.vehicles.filter((vehicle) => vehicle.status === '空闲')
    $('#dispatch-error').textContent = ''
    $('#dispatch-order-label').textContent = `${order.orderNo} · ${order.customer} · ${order.pickup} → ${order.destination}`
    if (!drivers.length || !vehicles.length) {
      $('#dispatch-fields').innerHTML = `<div class="form-field">${!drivers.length ? '没有空闲司机，请先添加或释放司机。' : ''}${!vehicles.length ? ' 没有空闲车辆，请先添加或释放车辆。' : ''}</div>`
      $('#dispatch-form button[type="submit"]').disabled = true
    } else {
      $('#dispatch-form button[type="submit"]').disabled = false
      $('#dispatch-fields').innerHTML = `
        <label class="form-field">选择司机<select name="driverId" required>${drivers.map((driver) => `<option value="${escapeHtml(driver.id)}">${escapeHtml(driver.name)} · ${escapeHtml(driver.phone)}</option>`).join('')}</select></label>
        <label class="form-field">选择车辆<select name="vehicleId" required>${vehicles.map((vehicle) => `<option value="${escapeHtml(vehicle.id)}">${escapeHtml(vehicle.plate)} · ${escapeHtml(vehicle.type)} · ${escapeHtml(vehicle.capacity)}</option>`).join('')}</select></label>`
    }
    $('#dispatch-form').dataset.orderId = order.id
    $('#dispatch-modal').showModal()
  }

  function handleDispatchSubmit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const order = state.orders.find((item) => item.id === event.currentTarget.dataset.orderId)
    const driver = state.drivers.find((item) => item.id === form.get('driverId'))
    const vehicle = state.vehicles.find((item) => item.id === form.get('vehicleId'))
    if (!order || order.status !== '待调度' || !driver || !vehicle || driver.status !== '空闲' || vehicle.status !== '空闲') {
      $('#dispatch-error').textContent = '订单或运力状态已变化，请关闭后重新选择。'
      return
    }
    order.driverId = driver.id
    order.vehicleId = vehicle.id
    order.status = '运输中'
    driver.status = '运输中'
    vehicle.status = '运输中'
    if (!persist()) return
    $('#dispatch-modal').close()
    render()
    showToast('派单成功，司机和车辆状态已更新')
  }

  function completeOrder(orderId) {
    const order = state.orders.find((item) => item.id === orderId)
    if (!order || order.status !== '运输中') return
    order.status = '已完成'
    const driver = state.drivers.find((item) => item.id === order.driverId)
    const vehicle = state.vehicles.find((item) => item.id === order.vehicleId)
    if (driver) driver.status = '空闲'
    if (vehicle) vehicle.status = '空闲'
    if (!persist()) return
    render()
    showToast('订单已完成，司机和车辆已释放')
  }

  function deleteOrder(orderId) {
    const order = state.orders.find((item) => item.id === orderId)
    if (!order || !window.confirm(`确定删除订单「${order.orderNo}」吗？此操作无法撤销。`)) return
    if (order.status === '运输中') {
      const driver = state.drivers.find((item) => item.id === order.driverId)
      const vehicle = state.vehicles.find((item) => item.id === order.vehicleId)
      if (driver) driver.status = '空闲'
      if (vehicle) vehicle.status = '空闲'
    }
    state.orders = state.orders.filter((item) => item.id !== orderId)
    if (!persist()) return
    render()
    showToast('订单已删除')
  }

  function deleteResource(kind, resourceId) {
    const resource = state[kind].find((item) => item.id === resourceId)
    if (!resource) return
    if (resource.status === '运输中') {
      showToast('该资源正在运输中，暂时无法删除')
      return
    }
    const label = kind === 'drivers' ? resource.name : resource.plate
    if (!window.confirm(`确定删除「${label}」吗？此操作无法撤销。`)) return
    state[kind] = state[kind].filter((item) => item.id !== resourceId)
    if (!persist()) return
    render()
    showToast('运力记录已删除')
  }

  function exportData() {
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), ...state }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `yunliu-logistics-${dateOffset(0)}.json`
    link.click()
    URL.revokeObjectURL(url)
    showToast('记录备份已下载')
  }

  async function importData(file) {
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text())
      const imported = { orders: parsed.orders, drivers: parsed.drivers, vehicles: parsed.vehicles }
      if (!isValidState(imported)) throw new Error('文件中未找到有效的订单、司机和车辆记录')
      const previous = state
      state = imported
      if (!persist()) {
        state = previous
        return
      }
      render()
      showToast(`已导入 ${state.orders.length} 个订单及运力记录`)
    } catch (error) {
      console.error('Could not import logistics records:', error)
      showToast(error instanceof SyntaxError ? '导入失败：文件不是有效的 JSON' : `导入失败：${error.message}`)
    } finally {
      $('#import-file').value = ''
    }
  }

  function init() {
    loadState()
    const now = new Date()
    $('#weekday').textContent = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(now)
    $('#today').textContent = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }).format(now)
    $$('.nav-item, [data-page]').forEach((button) => button.addEventListener('click', () => {
      if (button.dataset.page) setPage(button.dataset.page)
    }))
    document.addEventListener('click', (event) => {
      const action = event.target.closest('[data-action]')
      if (!action) return
      if (action.dataset.action === 'new-order') showRecordModal('order')
      if (action.dataset.action === 'new-resource') showRecordModal('resource')
      if (action.dataset.action === 'dispatch') showDispatchModal(action.dataset.id)
      if (action.dataset.action === 'complete') completeOrder(action.dataset.id)
      if (action.dataset.action === 'delete-order') deleteOrder(action.dataset.id)
      if (action.dataset.action === 'delete-resource') deleteResource(action.dataset.kind, action.dataset.id)
    })
    $('#modal-form').addEventListener('submit', handleRecordSubmit)
    $('#dispatch-form').addEventListener('submit', handleDispatchSubmit)
    $$('[data-close-modal]').forEach((button) => button.addEventListener('click', () => $('#modal').close()))
    $$('[data-close-dispatch]').forEach((button) => button.addEventListener('click', () => $('#dispatch-modal').close()))
    $('#order-filters').addEventListener('click', (event) => {
      const tab = event.target.closest('[data-order-filter]')
      if (!tab) return
      orderFilter = tab.dataset.orderFilter
      renderOrders()
    })
    $('#order-search').addEventListener('input', renderOrders)
    $('.resource-tabs').addEventListener('click', (event) => {
      const tab = event.target.closest('[data-resource-tab]')
      if (!tab) return
      resourceTab = tab.dataset.resourceTab
      renderResources()
    })
    $('#export-button').addEventListener('click', exportData)
    $('#import-button').addEventListener('click', () => $('#import-file').click())
    $('#import-file').addEventListener('change', (event) => importData(event.target.files[0]))
    render()
  }

  init()
})()
