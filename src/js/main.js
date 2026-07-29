// src/js/main.js
import Alpine from 'alpinejs';
// 常用插件按需引入
import focus from '@alpinejs/focus';
// 只引入核心+你需要的模块

import { Swiper } from 'swiper';
import { Navigation, Pagination, Autoplay, A11y } from 'swiper/modules';
// import 'swiper/css';
// import 'swiper/css/navigation';
// import 'swiper/css/pagination';

window.Swiper = Swiper;
window.SwiperModules = {
  Navigation,
  Pagination,
  Autoplay,
  A11y,
};

// 挂载全局，调试面板可直接访问
window.Alpine = Alpine;

// 注册插件
Alpine.plugin(focus);

// 开发环境配置
if (import.meta.env.mode === 'development') {
  // 屏蔽Shopify cart-sync CDN跨域脚本
  window.Shop = {
    loadFeatures: function () {
      return Promise.resolve();
    },
  };
  window.ShopifyAnalytics = {
    meta: { customer: { cart_sync: false } },
  };
}

// 全局状态示例（购物车、弹窗通用）
document.addEventListener('alpine:init', () => {
  // 购物车全局状态示例
  Alpine.store('cart', {
    data: null,
    loading: false,
    async fetchCart() {
      if (this.loading) {
        return;
      }
      this.loading = true;
      try {
        const res = await fetch('/cart.js');
        this.data = await res.json();
      } catch (error) {
        console.error(' ~ fetch cart error:', error);
      } finally {
        this.loading = false;
      }
    },
    get count() {
      return this.data?.item_count || 0;
    },
  });
  // 页面首次加载，初始化拉取购物车
  Alpine.store('cart').fetchCart();
  subscribe(PUB_SUB_EVENTS.cartUpdate, () => {
    // 购物车发生变化 → 重新拉取购物车，更新全局store
    Alpine.store('cart').fetchCart();
  });

  // ========= 新增：全局弹窗状态 =========
  Alpine.store('cartNotify', {
    show: false,
    item: { title: '', image: '', quantity: 1 },
    open(payload) {
      this.item = payload;
      this.show = true;
      setTimeout(() => this.close(), 3000);
    },
    close() {
      this.show = false;
    },
  });

  // ========== 新增：全局加购方法 ==========
  Alpine.store('cartActions', {
    // variantId：变体ID，qty：数量
    async addItem(variantId, qty = 1) {
      try {
        const response = await fetch('/cart/add.js', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            id: variantId,
            quantity: qty,
          }),
        });

        if (!response.ok) throw new Error('Cart Add failed');
        const productRes = await response.json();

        // 1. 刷新全局购物车数据 → 头部角标自动更新！
        await Alpine.store('cart').fetchCart();

        // 2. 直接调用全局store打开弹窗，不再操作DOM！
        Alpine.store('cartNotify').open({
          title: productRes.title,
          image: productRes.image,
          quantity: productRes.quantity,
        });

        return true;
      } catch (error) {
        console.error('加购失败：', error);
        alert('Failed to add product, check stock.');
        return false;
      }
    },
  });

  // ========== 变体数据 ===================
  Alpine.store('variantState', {
    // 当前选中变体
    selectedVariant: null,
    // 全部变体列表 [{id, available, title, price, image}]
    variants: [],

    // 同步变体数据（由原生product-form事件触发调用）
    syncVariant(variant) {
      this.selectedVariant = variant;
    },
    // 批量写入所有变体
    setAllVariants(list) {
      this.variants = list;
    },
    // 根据variantId 查询是否有库存
    isAvailable(variantId) {
      const target = this.variants.find((v) => v.id === variantId);
      return target?.available || false;
    },
  });
  // ========== 监听 Dawn product-form 原生 variant:change 事件 ==========
  subscribe(PUB_SUB_EVENTS.variantChange, (event) => {
    Alpine.store('variantState').syncVariant(event.data.variant);
  });
});
// 启动Alpine，仅执行一次
Alpine.start();

// 其他业务JS、Shopify事件监听写下方
document.addEventListener('shopify:section:load', () => {
  // Shopify主题编辑器拖拽区块后自动重渲染Alpine
  Alpine.initTree(document.body);
});
