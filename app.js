// Global Application State
let inventory = [];
let currentEditingId = null;

// Default Mock Data conforming to the four operations research inventory models
const mockProducts = [
  {
    id: "prod-1",
    name: "Tornillos de Titanio M8",
    sku: "SKU-EOQ-001",
    unit: "unidades",
    currentQty: 120,
    modelType: "eoq_basic",
    // Inputs
    demand: 12000,
    setupCost: 25,
    holdingCost: 2.40,
    leadTime: 5,
    workingDays: 240,
    // Calculated (will be calculated immediately on load)
    qOpt: 500,
    rop: 250
  },
  {
    id: "prod-2",
    name: "Planchas de Cobre 2x1m",
    sku: "SKU-DISC-002",
    unit: "láminas",
    currentQty: 60,
    modelType: "eoq_discount",
    // Inputs
    demand: 1000,
    setupCost: 50,
    holdingCostType: "percent", // percentage or fixed
    holdingCostRate: 20, // 20%
    holdingCost: 3.0, // placeholder, will calculate dynamically
    leadTime: 10,
    workingDays: 250,
    discountRanges: [
      { minQty: 0, maxQty: 99, price: 15.00 },
      { minQty: 100, maxQty: 499, price: 13.50 },
      { minQty: 500, maxQty: null, price: 12.00 }
    ],
    // Calculated
    qOpt: 500,
    rop: 40,
    optimalPrice: 12.00
  },
  {
    id: "prod-3",
    name: "Baterías de Litio 12V 100Ah",
    sku: "SKU-BACK-003",
    unit: "módulos",
    currentQty: -32, // negative reflects active backorders
    modelType: "eoq_shortages",
    // Inputs
    demand: 600,
    setupCost: 80,
    holdingCost: 10.00,
    shortageCost: 15.00,
    leadTime: 8,
    workingDays: 240,
    // Calculated
    qOpt: 126.49,
    rop: -30.60,
    maxShortage: 50.60,
    maxInventory: 75.89
  },
  {
    id: "prod-4",
    name: "Motor Eléctrico Brushless 48V",
    sku: "SKU-EPQ-004",
    unit: "unidades",
    currentQty: 12,
    modelType: "epq_production",
    // Inputs
    demand: 2500,
    setupCost: 100,
    holdingCost: 8.00,
    leadTime: 2,
    workingDays: 250,
    productionRate: 20, // daily production rate
    // Calculated
    qOpt: 353.55,
    rop: 20
  }
];

// Initialize the Application
document.addEventListener("DOMContentLoaded", () => {
  // Load data from LocalStorage or initialize with Mock Data
  const savedInventory = localStorage.getItem("inventory_data");
  if (savedInventory) {
    try {
      inventory = JSON.parse(savedInventory);
    } catch (e) {
      inventory = [...mockProducts];
    }
  } else {
    inventory = [...mockProducts];
  }

  // Perform calculations for all loaded items to ensure consistency
  inventory.forEach(prod => {
    recalculateProductMetrics(prod);
  });
  saveToLocalStorage();

  // Setup DOM Event Listeners
  setupEventListeners();
  
  // Initial Render
  renderDashboard();
});

// Event Listeners Configuration
function setupEventListeners() {
  // Drawer controls
  const btnAddProduct = document.getElementById("btn-add-product");
  const btnCloseDrawer = document.getElementById("btn-close-drawer");
  const btnCancelDrawer = document.getElementById("btn-cancel-drawer");
  const drawerBackdrop = document.getElementById("drawer-backdrop");
  const productForm = document.getElementById("product-form");
  const modelTypeSelect = document.getElementById("model-type");

  btnAddProduct.addEventListener("click", () => openDrawer());
  btnCloseDrawer.addEventListener("click", () => closeDrawer());
  btnCancelDrawer.addEventListener("click", () => closeDrawer());
  drawerBackdrop.addEventListener("click", () => closeDrawer());

  // Model switch dropdown -> alters input parameters fields dynamically
  modelTypeSelect.addEventListener("change", (e) => {
    toggleFormFields(e.target.value);
    triggerLivePreview();
  });

  // Attach change listener to all form controls for live feedback in drawer
  productForm.querySelectorAll("input, select").forEach(input => {
    input.addEventListener("input", triggerLivePreview);
    input.addEventListener("change", triggerLivePreview);
  });

  // Form Submission
  productForm.addEventListener("submit", handleFormSubmit);

  // Search & Filter
  const searchInput = document.getElementById("search-input");
  const filterModel = document.getElementById("filter-model");
  const filterStatus = document.getElementById("filter-status");

  searchInput.addEventListener("input", renderDashboard);
  filterModel.addEventListener("change", renderDashboard);
  filterStatus.addEventListener("change", renderDashboard);

  // Add Discount Range button
  const btnAddRange = document.getElementById("btn-add-discount-range");
  btnAddRange.addEventListener("click", addDiscountRangeRow);

  // Modal Analysis controls
  const modalOverlay = document.getElementById("modal-overlay");
  const btnCloseModal = document.getElementById("btn-close-modal");
  btnCloseModal.addEventListener("click", () => {
    modalOverlay.classList.remove("active");
  });
  modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) {
      modalOverlay.classList.remove("active");
    }
  });

  // Dark/Light Theme Toggle
  const themeToggle = document.getElementById("theme-toggle");
  themeToggle.addEventListener("click", () => {
    const currentTheme = document.documentElement.getAttribute("data-theme") || "dark";
    const nextTheme = currentTheme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", nextTheme);
    themeToggle.innerHTML = nextTheme === "dark" 
      ? `<svg viewBox="0 0 24 24"><path d="M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58c-.39-.39-1.03-.39-1.41 0s-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37c-.39-.39-1.03-.39-1.41 0s-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41l-1.06-1.06zm1.06-10.96c.39-.39.39-1.03 0-1.41s-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.01c.39-.39.39-1.03 0-1.41s-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z"/></svg>`
      : `<svg viewBox="0 0 24 24"><path d="M12.3 22h-.1c-5.5 0-10-4.5-10-10 0-4.8 3.5-8.9 8.2-9.8.6-.1 1.2.3 1.3.9.1.6-.2 1.2-.8 1.4-3.4.9-5.7 3.9-5.7 7.5 0 4.4 3.6 8 8 8 3.6 0 6.6-2.3 7.5-5.7.2-.6.8-.9 1.4-.8.6.1 1 .7.9 1.3-.9 4.7-5 8.2-9.8 8.2z"/></svg>`;
    showToast("Tema de color actualizado", "info");
  });
}

// Open Drawer for Add/Edit
function openDrawer(productId = null) {
  const drawer = document.getElementById("drawer");
  const drawerBackdrop = document.getElementById("drawer-backdrop");
  const drawerTitle = document.getElementById("drawer-title");
  const form = document.getElementById("product-form");
  
  form.reset();
  currentEditingId = productId;

  // Clear discount ranges list
  document.getElementById("discount-ranges-list").innerHTML = "";

  if (productId) {
    drawerTitle.innerText = "Editar Producto";
    const prod = inventory.find(p => p.id === productId);
    if (prod) {
      document.getElementById("prod-name").value = prod.name;
      document.getElementById("prod-sku").value = prod.sku;
      document.getElementById("prod-unit").value = prod.unit;
      document.getElementById("prod-qty").value = prod.currentQty;
      document.getElementById("model-type").value = prod.modelType;
      document.getElementById("demand").value = prod.demand;
      document.getElementById("setup-cost").value = prod.setupCost;
      document.getElementById("lead-time").value = prod.leadTime;
      document.getElementById("working-days").value = prod.workingDays;

      toggleFormFields(prod.modelType);

      // Model-specific loads
      if (prod.modelType === "eoq_basic") {
        document.getElementById("holding-cost").value = prod.holdingCost;
      } 
      else if (prod.modelType === "eoq_discount") {
        document.getElementById("holding-cost-type").value = prod.holdingCostType || "fixed";
        if (prod.holdingCostType === "percent") {
          document.getElementById("holding-cost-rate").value = prod.holdingCostRate || "";
          document.getElementById("holding-cost").value = "";
        } else {
          document.getElementById("holding-cost").value = prod.holdingCost || "";
          document.getElementById("holding-cost-rate").value = "";
        }
        
        // Populate discounts
        if (prod.discountRanges && prod.discountRanges.length > 0) {
          prod.discountRanges.forEach(range => {
            addDiscountRangeRow(range.minQty, range.maxQty, range.price);
          });
        }
      } 
      else if (prod.modelType === "eoq_shortages") {
        document.getElementById("holding-cost").value = prod.holdingCost;
        document.getElementById("shortage-cost").value = prod.shortageCost;
      } 
      else if (prod.modelType === "epq_production") {
        document.getElementById("holding-cost").value = prod.holdingCost;
        document.getElementById("production-rate").value = prod.productionRate;
      }
    }
  } else {
    drawerTitle.innerText = "Añadir Producto";
    toggleFormFields("eoq_basic");
    // Add default row to discounts just in case they select it later
    addDiscountRangeRow(0, 99, 10.00);
    addDiscountRangeRow(100, null, 9.00);
  }

  drawer.classList.add("active");
  drawerBackdrop.classList.add("active");
  triggerLivePreview();
}

// Close Drawer
function closeDrawer() {
  const drawer = document.getElementById("drawer");
  const drawerBackdrop = document.getElementById("drawer-backdrop");
  drawer.classList.remove("active");
  drawerBackdrop.classList.remove("active");
  currentEditingId = null;
}

// Dynamic Input Visibility depending on selected model
function toggleFormFields(modelType) {
  const rowHolding = document.getElementById("row-holding-cost");
  const rowHoldingType = document.getElementById("row-holding-type");
  const rowHoldingRate = document.getElementById("row-holding-rate");
  const rowShortage = document.getElementById("row-shortage-cost");
  const rowProduction = document.getElementById("row-production-rate");
  const containerDiscount = document.getElementById("container-discount-manager");

  // Reset displays
  rowHolding.style.display = "block";
  rowHoldingType.style.display = "none";
  rowHoldingRate.style.display = "none";
  rowShortage.style.display = "none";
  rowProduction.style.display = "none";
  containerDiscount.style.display = "none";

  if (modelType === "eoq_basic") {
    // Basic EOQ uses standard holding cost
  } 
  else if (modelType === "eoq_discount") {
    rowHoldingType.style.display = "block";
    containerDiscount.style.display = "block";
    const type = document.getElementById("holding-cost-type").value;
    if (type === "percent") {
      rowHolding.style.display = "none";
      rowHoldingRate.style.display = "block";
    } else {
      rowHolding.style.display = "block";
      rowHoldingRate.style.display = "none";
    }
  } 
  else if (modelType === "eoq_shortages") {
    rowShortage.style.display = "block";
  } 
  else if (modelType === "epq_production") {
    rowProduction.style.display = "block";
  }
}

// Add row to discount manager table in drawer
function addDiscountRangeRow(min = 0, max = null, price = 0.00) {
  const list = document.getElementById("discount-ranges-list");
  const div = document.createElement("div");
  div.className = "discount-range-row";
  div.innerHTML = `
    <input type="number" class="form-control range-min" placeholder="Min" value="${min}" min="0" required>
    <input type="number" class="form-control range-max" placeholder="Max (Opcional)" value="${max !== null && max !== undefined ? max : ''}" min="1">
    <input type="number" step="0.01" class="form-control range-price" placeholder="Precio Unitario" value="${price}" min="0.01" required>
    <button type="button" class="btn-remove-range" onclick="this.parentElement.remove(); triggerLivePreview();">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
    </button>
  `;
  list.appendChild(div);
  
  // Attach input listener to new fields to refresh live preview
  div.querySelectorAll("input").forEach(inp => {
    inp.addEventListener("input", triggerLivePreview);
  });
  
  triggerLivePreview();
}

// Extract ranges from UI for calculations
function getDiscountRangesFromUI() {
  const rows = document.querySelectorAll("#discount-ranges-list .discount-range-row");
  const ranges = [];
  rows.forEach(row => {
    const min = parseFloat(row.querySelector(".range-min").value) || 0;
    const maxVal = row.querySelector(".range-max").value;
    const max = maxVal === "" ? null : parseFloat(maxVal);
    const price = parseFloat(row.querySelector(".range-price").value) || 0.01;
    ranges.push({ minQty: min, maxQty: max, price: price });
  });
  // Sort ranges by min quantity ascending
  ranges.sort((a, b) => a.minQty - b.minQty);
  return ranges;
}

// Run real-time mathematics and update drawer live indicators
function triggerLivePreview() {
  // Get active form inputs
  const modelType = document.getElementById("model-type").value;
  const demand = parseFloat(document.getElementById("demand").value) || 0;
  const setupCost = parseFloat(document.getElementById("setup-cost").value) || 0;
  const leadTime = parseFloat(document.getElementById("lead-time").value) || 0;
  const workingDays = parseFloat(document.getElementById("working-days").value) || 250;
  
  let holdingCost = parseFloat(document.getElementById("holding-cost").value) || 0;
  const shortageCost = parseFloat(document.getElementById("shortage-cost").value) || 0;
  const productionRate = parseFloat(document.getElementById("production-rate").value) || 0;
  const holdingCostType = document.getElementById("holding-cost-type").value;
  const holdingCostRate = parseFloat(document.getElementById("holding-cost-rate").value) || 0;

  // Validation feedback helper
  const errBox = document.getElementById("drawer-error-msg");
  if (errBox) errBox.style.display = "none";

  let qOpt = 0;
  let rop = 0;

  // Perform operational research math depending on selected model
  if (demand > 0 && setupCost > 0 && workingDays > 0) {
    const d = demand / workingDays; // daily demand

    if (modelType === "eoq_basic" && holdingCost > 0) {
      qOpt = Math.sqrt((2 * demand * setupCost) / holdingCost);
      rop = d * leadTime;
    } 
    
    else if (modelType === "eoq_discount") {
      const ranges = getDiscountRangesFromUI();
      if (ranges.length > 0) {
        let bestQ = null;
        let lowestCost = Infinity;

        ranges.forEach(range => {
          let H_j = holdingCost;
          if (holdingCostType === "percent") {
            H_j = (holdingCostRate / 100) * range.price;
          }

          if (H_j > 0) {
            // Calculated theoretical optimal Q for this range
            let Q_j = Math.sqrt((2 * demand * setupCost) / H_j);
            let Q_feasible = Q_j;

            // Feasibility checks
            if (Q_j < range.minQty) {
              Q_feasible = range.minQty; // adjust to price break threshold
            } else if (range.maxQty !== null && Q_j > range.maxQty) {
              Q_feasible = range.maxQty; // limit to range boundary
            }

            // Total Cost calculation: Purchasing + Ordering + Holding
            const tc = (demand * range.price) + 
                       ((demand / Q_feasible) * setupCost) + 
                       ((Q_feasible / 2) * H_j);

            if (tc < lowestCost) {
              lowestCost = tc;
              bestQ = Q_feasible;
            }
          }
        });

        qOpt = bestQ || 0;
        rop = d * leadTime;
      }
    } 
    
    else if (modelType === "eoq_shortages" && holdingCost > 0 && shortageCost > 0) {
      // Q* with backorders
      qOpt = Math.sqrt(((2 * demand * setupCost) / holdingCost) * ((holdingCost + shortageCost) / shortageCost));
      const sOpt = qOpt * (holdingCost / (holdingCost + shortageCost)); // optimal max shortage
      rop = (d * leadTime) - sOpt; // ROP takes backorders into account
    } 
    
    else if (modelType === "epq_production" && holdingCost > 0 && productionRate > 0) {
      if (productionRate <= d) {
        if (errBox) {
          errBox.innerText = `Error: La tasa de producción diaria (${productionRate}) debe ser mayor que la demanda diaria (${d.toFixed(2)}).`;
          errBox.style.display = "block";
        }
        qOpt = 0;
        rop = 0;
      } else {
        qOpt = Math.sqrt((2 * demand * setupCost) / (holdingCost * (1 - (d / productionRate))));
        rop = d * leadTime;
      }
    }
  }

  // Update Drawer Realtime Labels
  document.getElementById("preview-q").innerText = qOpt > 0 ? qOpt.toFixed(2) : "---";
  document.getElementById("preview-rop").innerText = rop !== 0 ? rop.toFixed(2) : "---";
}

// Global Operations Research Recalculations for individual items
function recalculateProductMetrics(prod) {
  const d = prod.demand / prod.workingDays;

  if (prod.modelType === "eoq_basic") {
    prod.qOpt = Math.sqrt((2 * prod.demand * prod.setupCost) / prod.holdingCost);
    prod.rop = d * prod.leadTime;
  } 
  
  else if (prod.modelType === "eoq_discount") {
    if (prod.discountRanges && prod.discountRanges.length > 0) {
      let bestQ = null;
      let lowestCost = Infinity;
      let optimalPrice = 0;

      prod.discountRanges.forEach(range => {
        let H_j = prod.holdingCost;
        if (prod.holdingCostType === "percent") {
          H_j = (prod.holdingCostRate / 100) * range.price;
        }

        let Q_j = Math.sqrt((2 * prod.demand * prod.setupCost) / H_j);
        let Q_feasible = Q_j;

        if (Q_j < range.minQty) {
          Q_feasible = range.minQty;
        } else if (range.maxQty !== null && Q_j > range.maxQty) {
          Q_feasible = range.maxQty;
        }

        const tc = (prod.demand * range.price) + 
                   ((prod.demand / Q_feasible) * prod.setupCost) + 
                   ((Q_feasible / 2) * H_j);

        if (tc < lowestCost) {
          lowestCost = tc;
          bestQ = Q_feasible;
          optimalPrice = range.price;
          prod.holdingCost = H_j; // lock in holding cost for this range in main state
        }
      });

      prod.qOpt = bestQ;
      prod.rop = d * prod.leadTime;
      prod.optimalPrice = optimalPrice;
    }
  } 
  
  else if (prod.modelType === "eoq_shortages") {
    prod.qOpt = Math.sqrt(((2 * prod.demand * prod.setupCost) / prod.holdingCost) * ((prod.holdingCost + prod.shortageCost) / prod.shortageCost));
    prod.maxShortage = prod.qOpt * (prod.holdingCost / (prod.holdingCost + prod.shortageCost));
    prod.maxInventory = prod.qOpt - prod.maxShortage;
    prod.rop = (d * prod.leadTime) - prod.maxShortage;
  } 
  
  else if (prod.modelType === "epq_production") {
    const p = prod.productionRate;
    if (p > d) {
      prod.qOpt = Math.sqrt((2 * prod.demand * prod.setupCost) / (prod.holdingCost * (1 - (d / p))));
      prod.rop = d * prod.leadTime;
    } else {
      prod.qOpt = 0;
      prod.rop = 0;
    }
  }
}

// Form Submission Handler
function handleFormSubmit(e) {
  e.preventDefault();

  const modelType = document.getElementById("model-type").value;
  const demand = parseFloat(document.getElementById("demand").value);
  const setupCost = parseFloat(document.getElementById("setup-cost").value);
  const leadTime = parseFloat(document.getElementById("lead-time").value);
  const workingDays = parseFloat(document.getElementById("working-days").value);
  const currentQty = parseFloat(document.getElementById("prod-qty").value);

  // Validate critical EPQ rule
  if (modelType === "epq_production") {
    const p = parseFloat(document.getElementById("production-rate").value);
    const d = demand / workingDays;
    if (p <= d) {
      showToast("Error: La tasa de producción debe exceder la demanda diaria.", "danger");
      return;
    }
  }

  // Build product payload
  const productData = {
    id: currentEditingId || "prod-" + Date.now(),
    name: document.getElementById("prod-name").value.trim(),
    sku: document.getElementById("prod-sku").value.trim() || ("SKU-" + Math.floor(Math.random() * 10000)),
    unit: document.getElementById("prod-unit").value.trim() || "unidades",
    currentQty: currentQty,
    modelType: modelType,
    demand: demand,
    setupCost: setupCost,
    leadTime: leadTime,
    workingDays: workingDays,
  };

  // Extract model specific values
  if (modelType === "eoq_basic") {
    productData.holdingCost = parseFloat(document.getElementById("holding-cost").value);
  } 
  else if (modelType === "eoq_discount") {
    productData.holdingCostType = document.getElementById("holding-cost-type").value;
    if (productData.holdingCostType === "percent") {
      productData.holdingCostRate = parseFloat(document.getElementById("holding-cost-rate").value);
    } else {
      productData.holdingCost = parseFloat(document.getElementById("holding-cost").value);
    }
    productData.discountRanges = getDiscountRangesFromUI();
    if (productData.discountRanges.length === 0) {
      showToast("Debe agregar al menos un rango de precio.", "warning");
      return;
    }
  } 
  else if (modelType === "eoq_shortages") {
    productData.holdingCost = parseFloat(document.getElementById("holding-cost").value);
    productData.shortageCost = parseFloat(document.getElementById("shortage-cost").value);
  } 
  else if (modelType === "epq_production") {
    productData.holdingCost = parseFloat(document.getElementById("holding-cost").value);
    productData.productionRate = parseFloat(document.getElementById("production-rate").value);
  }

  // Calculate parameters
  recalculateProductMetrics(productData);

  // Add or edit array
  if (currentEditingId) {
    const idx = inventory.findIndex(p => p.id === currentEditingId);
    if (idx !== -1) {
      inventory[idx] = productData;
      showToast("Producto actualizado correctamente", "success");
    }
  } else {
    inventory.push(productData);
    showToast("Producto añadido al catálogo", "success");
  }

  saveToLocalStorage();
  closeDrawer();
  renderDashboard();
}

// Delete Product
function deleteProduct(productId) {
  if (confirm("¿Está seguro de que desea eliminar este producto?")) {
    inventory = inventory.filter(p => p.id !== productId);
    saveToLocalStorage();
    renderDashboard();
    showToast("Producto eliminado", "danger");
  }
}

// Save status to local storage
function saveToLocalStorage() {
  localStorage.setItem("inventory_data", JSON.stringify(inventory));
}

// Render Table Catalog & KPI Cards
function renderDashboard() {
  const tableBody = document.getElementById("inventory-table-body");
  const searchVal = document.getElementById("search-input").value.toLowerCase();
  const filterM = document.getElementById("filter-model").value;
  const filterS = document.getElementById("filter-status").value;

  tableBody.innerHTML = "";

  let filtered = inventory.filter(prod => {
    // Search match
    const matchSearch = prod.name.toLowerCase().includes(searchVal) || prod.sku.toLowerCase().includes(searchVal);
    
    // Model match
    const matchModel = filterM === "all" || prod.modelType === filterM;
    
    // Warning status match
    const isAlert = prod.currentQty <= prod.rop;
    const matchStatus = filterS === "all" || 
                        (filterS === "alert" && isAlert) || 
                        (filterS === "ok" && !isAlert);

    return matchSearch && matchModel && matchStatus;
  });

  // KPI Counters
  let totalProducts = inventory.length;
  let reorderAlerts = inventory.filter(p => p.currentQty <= p.rop).length;
  let totalInvestments = 0; // sum of Q* * unitCost
  
  filtered.forEach(prod => {
    const isAlert = prod.currentQty <= prod.rop;
    const row = document.createElement("tr");

    // Display units/labels
    let modelName = "";
    switch (prod.modelType) {
      case "eoq_basic": modelName = "EOQ Básico"; break;
      case "eoq_discount": modelName = "EOQ c/Descuento"; break;
      case "eoq_shortages": modelName = "EOQ c/Faltantes"; break;
      case "epq_production": modelName = "EPQ/POQ"; break;
    }

    // Cost evaluation for investments KPI (uses price breaks or estimated cost/holding)
    let unitCostVal = 0;
    if (prod.modelType === "eoq_discount") {
      unitCostVal = prod.optimalPrice || 10;
    } else {
      // Estimate cost if not directly set: H is usually i * C. If H is holding, assume standard unit value = H / 0.20
      unitCostVal = prod.holdingCost ? (prod.holdingCost / 0.25) : 20; 
    }
    totalInvestments += (prod.qOpt * unitCostVal);

    // Calculate percentage fill of inventory compared to ROP
    let progressPercent = 0;
    if (prod.currentQty > 0) {
      progressPercent = Math.min((prod.currentQty / (prod.rop * 2 || 100)) * 100, 100);
    }

    row.innerHTML = `
      <td>
        <div class="product-cell">
          <span class="product-name">${prod.name}</span>
          <span class="product-sku">${prod.sku}</span>
        </div>
      </td>
      <td>
        <strong>${prod.currentQty.toFixed(1)}</strong> <span class="text-muted" style="font-size:0.75rem">${prod.unit}</span>
        <div class="inventory-progress-bar">
          <div class="inventory-progress-fill ${isAlert ? 'warning' : ''}" style="width: ${progressPercent}%"></div>
        </div>
      </td>
      <td><span class="badge badge-model">${modelName}</span></td>
      <td><strong>${prod.qOpt.toFixed(1)}</strong></td>
      <td><strong>${prod.rop.toFixed(1)}</strong></td>
      <td>
        <span class="badge ${isAlert ? 'badge-danger' : 'badge-success'}">
          ${isAlert ? '¡Hacer Pedido!' : 'Stock Adecuado'}
        </span>
      </td>
      <td>
        <div class="table-actions">
          <button class="btn-action analytics" title="Análisis Matemático" onclick="openAnalysisModal('${prod.id}')">
            <svg viewBox="0 0 24 24"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z"/></svg>
          </button>
          <button class="btn-action edit" title="Editar" onclick="openDrawer('${prod.id}')">
            <svg viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
          </button>
          <button class="btn-action delete" title="Eliminar" onclick="deleteProduct('${prod.id}')">
            <svg viewBox="0 0 24 24"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
          </button>
        </div>
      </td>
    `;
    tableBody.appendChild(row);
  });

  if (filtered.length === 0) {
    const row = document.createElement("tr");
    row.innerHTML = `<td colspan="7" style="text-align: center; color: var(--text-muted); padding: 3rem;">No se encontraron productos en el catálogo.</td>`;
    tableBody.appendChild(row);
  }

  // Update KPI counters on UI
  document.getElementById("kpi-total-skus").innerText = totalProducts;
  document.getElementById("kpi-alerts").innerText = reorderAlerts;
  document.getElementById("kpi-investment").innerText = "$" + totalInvestments.toLocaleString("es-MX", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

// Opening the Advanced Operations Research details Modal
function openAnalysisModal(productId) {
  const prod = inventory.find(p => p.id === productId);
  if (!prod) return;

  const modalOverlay = document.getElementById("modal-overlay");
  
  // Set text labels
  document.getElementById("modal-prod-name").innerText = prod.name;
  document.getElementById("modal-prod-sku").innerText = `SKU: ${prod.sku} | Modelo de Inventario Activo`;

  // Display raw inputs
  document.getElementById("val-demand").innerText = prod.demand.toLocaleString();
  document.getElementById("val-setup").innerText = `$${prod.setupCost.toFixed(2)}`;
  document.getElementById("val-leadtime").innerText = `${prod.leadTime} días`;
  document.getElementById("val-q").innerText = `${prod.qOpt.toFixed(2)} ${prod.unit}`;
  document.getElementById("val-rop").innerText = `${prod.rop.toFixed(2)} ${prod.unit}`;

  // Fill up math details and mathematical formulas breakdown dynamically
  const mathFormulaSection = document.getElementById("formula-details-breakdown");
  let formulaHTML = "";
  const d = prod.demand / prod.workingDays;

  if (prod.modelType === "eoq_basic") {
    formulaHTML = `
      <div class="formula-block">
        <strong>Fórmula de Cantidad Óptima (EOQ):</strong>
        <div class="formula-expr">Q* = √(2DS / H)</div>
        <p>Q* = √((2 × ${prod.demand} × ${prod.setupCost}) / ${prod.holdingCost}) = <strong>${prod.qOpt.toFixed(2)}</strong> unidades.</p>
      </div>
      <div class="formula-block">
        <strong>Fórmula de Punto de Reorden (ROP):</strong>
        <div class="formula-expr">ROP = d × L</div>
        <p>Donde la demanda diaria (d) = D / N = ${prod.demand} / ${prod.workingDays} = ${d.toFixed(2)} u/día.</p>
        <p>ROP = ${d.toFixed(2)} × ${prod.leadTime} = <strong>${prod.rop.toFixed(2)}</strong> unidades.</p>
      </div>
    `;
  } 
  
  else if (prod.modelType === "eoq_discount") {
    let holdingText = prod.holdingCostType === "percent" 
      ? `i × Costo = ${prod.holdingCostRate}% × $${prod.optimalPrice.toFixed(2)} = $${prod.holdingCost.toFixed(2)}` 
      : `$${prod.holdingCost.toFixed(2)} (Fijo)`;
      
    formulaHTML = `
      <div class="formula-block">
        <strong>Costo de Mantener Ajustado (H):</strong>
        <p>${holdingText}</p>
      </div>
      <div class="formula-block">
        <strong>Costo Total Anual Optimizado (TC):</strong>
        <div class="formula-expr">TC = D·C + (D/Q)·S + (Q/2)·H</div>
        <p>Evaluando todos los tramos de precio break-point para el menor costo:</p>
        <ul>
          ${prod.discountRanges.map(r => {
            const h_j = prod.holdingCostType === "percent" ? (prod.holdingCostRate/100)*r.price : prod.holdingCost;
            let q_theo = Math.sqrt((2 * prod.demand * prod.setupCost) / h_j);
            let q_feas = q_theo;
            if (q_theo < r.minQty) q_feas = r.minQty;
            else if (r.maxQty !== null && q_theo > r.maxQty) q_feas = r.maxQty;
            
            const tc = (prod.demand * r.price) + ((prod.demand / q_feas) * prod.setupCost) + ((q_feas / 2) * h_j);
            const isOpt = Math.abs(q_feas - prod.qOpt) < 0.1 && Math.abs(r.price - prod.optimalPrice) < 0.01;
            return `<li style="${isOpt ? 'color: var(--color-success); font-weight: bold;' : ''}">
              Cant: [${r.minQty} - ${r.maxQty || '∞'}] (Precio $${r.price.toFixed(2)}) -> 
              Q factible: ${q_feas.toFixed(1)} -> TC = $${tc.toLocaleString("es-MX", {maximumFractionDigits: 1})} ${isOpt ? '★ (Óptimo)' : ''}
            </li>`;
          }).join('')}
        </ul>
      </div>
    `;
  } 
  
  else if (prod.modelType === "eoq_shortages") {
    formulaHTML = `
      <div class="formula-block">
        <strong>Fórmula EOQ con Faltantes Planeados:</strong>
        <div class="formula-expr">Q* = √((2DS / H) × ((H + Cf) / Cf))</div>
        <p>Q* = √((2 × ${prod.demand} × ${prod.setupCost} / ${prod.holdingCost}) × ((${prod.holdingCost} + ${prod.shortageCost}) / ${prod.shortageCost})) = <strong>${prod.qOpt.toFixed(2)}</strong> unidades.</p>
      </div>
      <div class="formula-block">
        <strong>Faltante Máximo Permitido (S*):</strong>
        <div class="formula-expr">S* = Q* × (H / (H + Cf))</div>
        <p>S* = ${prod.qOpt.toFixed(2)} × (${prod.holdingCost} / (${prod.holdingCost} + ${prod.shortageCost})) = <strong>${prod.maxShortage.toFixed(2)}</strong> unidades.</p>
      </div>
      <div class="formula-block">
        <strong>Punto de Reorden Ajustado (ROP):</strong>
        <div class="formula-expr">ROP = (d × L) - S*</div>
        <p>ROP = (${d.toFixed(2)} × ${prod.leadTime}) - ${prod.maxShortage.toFixed(2)} = <strong>${prod.rop.toFixed(2)}</strong> unidades.</p>
        <p class="form-help" style="color:var(--accent)">Nota: El ROP negativo indica que se ordena cuando ya existe escasez planeada.</p>
      </div>
    `;
  } 
  
  else if (prod.modelType === "epq_production") {
    formulaHTML = `
      <div class="formula-block">
        <strong>Fórmula de Producción Económica (EPQ):</strong>
        <div class="formula-expr">Q*p = √((2DS) / (H × (1 - d/p)))</div>
        <p>Demanda diaria (d) = D/N = ${d.toFixed(2)} u/día. Tasa Producción (p) = ${prod.productionRate} u/día.</p>
        <p>Q*p = √((2 × ${prod.demand} × ${prod.setupCost}) / (${prod.holdingCost} × (1 - ${d.toFixed(2)}/${prod.productionRate}))) = <strong>${prod.qOpt.toFixed(2)}</strong> unidades.</p>
      </div>
      <div class="formula-block">
        <strong>Inventario Máximo de Lote (Imax):</strong>
        <div class="formula-expr">Imax = Q* × (1 - d/p)</div>
        <p>Imax = ${prod.qOpt.toFixed(2)} × (1 - ${d.toFixed(2)}/${prod.productionRate}) = <strong>${(prod.qOpt * (1 - d/prod.productionRate)).toFixed(2)}</strong> unidades.</p>
      </div>
    `;
  }

  mathFormulaSection.innerHTML = formulaHTML;

  // Active the Modal layout
  modalOverlay.classList.add("active");

  // Wait for transitions to finish and then draw the beautiful interactive sawtooth graph
  setTimeout(() => {
    drawSawtoothGraph(prod);
  }, 150);
}

// Drawing dynamic sawtooth inventory cycles on Canvas
function drawSawtoothGraph(prod) {
  const canvas = document.getElementById("sawtooth-canvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;

  // Set real pixel resolution for high quality rendering
  canvas.width = width * window.devicePixelRatio;
  canvas.height = height * window.devicePixelRatio;
  ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

  ctx.clearRect(0, 0, width, height);

  // Layout parameters
  const paddingLeft = 50;
  const paddingRight = 30;
  const paddingTop = 30;
  const paddingBottom = 40;

  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;

  // Draw Grid Lines and Axes
  ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  ctx.lineWidth = 1;
  
  // Grid lines
  for (let i = 1; i <= 5; i++) {
    const y = paddingTop + (chartHeight / 5) * i;
    ctx.beginPath();
    ctx.moveTo(paddingLeft, y);
    ctx.lineTo(width - paddingRight, y);
    ctx.stroke();
  }

  // Draw Primary Axes
  ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
  ctx.lineWidth = 2;
  
  // Y Axis
  ctx.beginPath();
  ctx.moveTo(paddingLeft, paddingTop - 10);
  ctx.lineTo(paddingLeft, height - paddingBottom);
  ctx.stroke();

  // X Axis
  ctx.beginPath();
  ctx.moveTo(paddingLeft, height - paddingBottom);
  ctx.lineTo(width - paddingRight + 10, height - paddingBottom);
  ctx.stroke();

  // X & Y Labels
  ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
  ctx.font = "10px Inter, sans-serif";
  ctx.fillText("Tiempo (t)", width - paddingRight - 30, height - paddingBottom + 20);
  
  ctx.save();
  ctx.translate(paddingLeft - 35, paddingTop + 40);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText("Inventario (I)", 0, 0);
  ctx.restore();

  // Mathematical scaling depending on model values
  let maxI = prod.qOpt;
  let minI = 0;
  
  if (prod.modelType === "eoq_shortages") {
    maxI = prod.maxInventory || (prod.qOpt * 0.6);
    minI = -prod.maxShortage || -(prod.qOpt * 0.4);
  } else if (prod.modelType === "epq_production") {
    const d = prod.demand / prod.workingDays;
    maxI = prod.qOpt * (1 - d / prod.productionRate);
  }

  // Value mapping helper
  const getY = (val) => {
    const pct = (val - minI) / (maxI - minI);
    return height - paddingBottom - (pct * chartHeight);
  };

  const getX = (val) => {
    return paddingLeft + (val * chartWidth);
  };

  // Draw Reorder Point (ROP) dashed line
  const yRop = getY(prod.rop);
  if (yRop >= paddingTop && yRop <= height - paddingBottom) {
    ctx.strokeStyle = "rgba(239, 68, 68, 0.6)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(paddingLeft, yRop);
    ctx.lineTo(width - paddingRight, yRop);
    ctx.stroke();
    ctx.setLineDash([]); // clear dash

    ctx.fillStyle = "rgba(239, 68, 68, 0.85)";
    ctx.font = "bold 9px Inter, sans-serif";
    ctx.fillText(`ROP = ${prod.rop.toFixed(1)}`, width - paddingRight - 60, yRop - 4);
  }

  // Draw 0 line if shortages (backorders) exist
  if (minI < 0) {
    const yZero = getY(0);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(paddingLeft, yZero);
    ctx.lineTo(width - paddingRight, yZero);
    ctx.stroke();
    
    ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
    ctx.fillText("0", paddingLeft - 15, yZero + 3);
  }

  // Plot Sawtooth Cycle Curves
  ctx.strokeStyle = "rgba(59, 130, 246, 1)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();

  // We draw 2 full order cycles
  if (prod.modelType === "epq_production") {
    // POQ/EPQ gradual build and drain
    const buildTime = 0.4; // 40% of cycle is build
    const drainTime = 0.6; // 60% of cycle is drain
    
    // Cycle 1
    ctx.moveTo(getX(0), getY(0));
    ctx.lineTo(getX(buildTime), getY(maxI)); // build up phase
    ctx.lineTo(getX(buildTime + drainTime), getY(0)); // depletion phase

    // Cycle 2
    ctx.lineTo(getX(1.0 + buildTime), getY(maxI)); // build up phase
    ctx.lineTo(getX(2.0), getY(0)); // depletion phase
    ctx.stroke();

    // Fill area below EPQ cycle
    ctx.fillStyle = "rgba(59, 130, 246, 0.08)";
    ctx.lineTo(getX(2.0), getY(0));
    ctx.lineTo(getX(2.0), height - paddingBottom);
    ctx.lineTo(getX(0), height - paddingBottom);
    ctx.fill();

  } 
  else if (prod.modelType === "eoq_shortages") {
    // Backorder cycle: instant order arrival at -S* raising it to Imax, linear decrease to -S*
    const cycle1PriceBreak = 0.6; // inventory above 0
    
    // Cycle 1
    ctx.moveTo(getX(0), getY(maxI)); // starts at Imax
    ctx.lineTo(getX(1.0), getY(minI)); // depletes down to shortage -S*
    
    // Cycle 2 (Instant replenishment of Q* up to Imax)
    ctx.lineTo(getX(1.0), getY(maxI));
    ctx.lineTo(getX(2.0), getY(minI));
    ctx.stroke();

    // Color code the shortage zone in subtle red/orange
    const yZero = getY(0);
    ctx.fillStyle = "rgba(239, 68, 68, 0.08)";
    ctx.beginPath();
    ctx.moveTo(getX(0), yZero);
    ctx.lineTo(getX(1.0), getY(minI));
    ctx.lineTo(getX(1.0), yZero);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(getX(1.0), yZero);
    ctx.lineTo(getX(2.0), getY(minI));
    ctx.lineTo(getX(2.0), yZero);
    ctx.fill();

    // Color code surplus in blue
    ctx.fillStyle = "rgba(59, 130, 246, 0.08)";
    ctx.beginPath();
    ctx.moveTo(getX(0), getY(maxI));
    ctx.lineTo(getX(cycle1PriceBreak), yZero);
    ctx.lineTo(getX(0), yZero);
    ctx.fill();

  } 
  else {
    // Standard EOQ / Quantity Discount (instant receipt, linear drain)
    // Cycle 1
    ctx.moveTo(getX(0), getY(maxI));
    ctx.lineTo(getX(1.0), getY(0));
    
    // Cycle 2
    ctx.lineTo(getX(1.0), getY(maxI));
    ctx.lineTo(getX(2.0), getY(0));
    ctx.stroke();

    // Fill visual color
    ctx.fillStyle = "rgba(59, 130, 246, 0.08)";
    ctx.lineTo(getX(2.0), getY(0));
    ctx.lineTo(getX(2.0), height - paddingBottom);
    ctx.lineTo(getX(0), height - paddingBottom);
    ctx.fill();
  }

  // Draw current inventory position marker on graph
  if (prod.currentQty >= minI && prod.currentQty <= maxI) {
    const yCurr = getY(prod.currentQty);
    // Estimate a mock horizontal position just to place the dot on the slope
    let xCurrPct = 0.35; // default position
    if (prod.modelType === "epq_production") {
      xCurrPct = 0.2; // place in build phase
    }
    const xCurr = getX(xCurrPct);

    ctx.fillStyle = prod.currentQty <= prod.rop ? "var(--color-danger)" : "var(--color-success)";
    ctx.beginPath();
    ctx.arc(xCurr, yCurr, 6, 0, Math.PI * 2);
    ctx.fill();
    
    // White ring
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(xCurr, yCurr, 6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#fff";
    ctx.font = "bold 9px Inter, sans-serif";
    ctx.fillText(`Stock Actual = ${prod.currentQty}`, xCurr + 10, yCurr + 3);
  }

  // Draw Y Axis limits text labels
  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  ctx.font = "9px Inter, sans-serif";
  ctx.fillText(`${maxI.toFixed(0)}`, paddingLeft - 22, getY(maxI) + 3);
  
  if (prod.modelType === "eoq_shortages") {
    ctx.fillText(`${minI.toFixed(0)}`, paddingLeft - 22, getY(minI) + 3);
  } else {
    ctx.fillText("0", paddingLeft - 15, height - paddingBottom + 3);
  }
}

// Toast Notifications helper
function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  
  // Icon picker
  let icon = "";
  if (type === "success") icon = "✓";
  else if (type === "danger") icon = "✗";
  else if (type === "warning") icon = "⚠";
  else icon = "ℹ";

  toast.innerHTML = `
    <span><strong>${icon}</strong> ${message}</span>
    <button class="toast-close" onclick="this.parentElement.remove()">×</button>
  `;
  container.appendChild(toast);

  // Auto remove toast after 4.5 seconds
  setTimeout(() => {
    toast.style.animation = "toast-in 0.3s ease reverse forwards";
    setTimeout(() => {
      toast.remove();
    }, 300);
  }, 4500);
}
