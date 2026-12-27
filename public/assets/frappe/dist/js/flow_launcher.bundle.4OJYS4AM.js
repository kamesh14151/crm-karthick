(()=>{var L=Object.defineProperty;var w=Object.getOwnPropertySymbols;var T=Object.prototype.hasOwnProperty,$=Object.prototype.propertyIsEnumerable;var v=(a,e,t)=>e in a?L(a,e,{enumerable:!0,configurable:!0,writable:!0,value:t}):a[e]=t,l=(a,e)=>{for(var t in e||(e={}))T.call(e,t)&&v(a,t,e[t]);if(w)for(var t of w(e))$.call(e,t)&&v(a,t,e[t]);return a};var d=new Map;function k(a,e,t={}){let s=C(e);if(typeof t.resolve!="function")throw new Error("mountIsland: no resolve(name) given");y(s);let i={name:a,resolve:t.resolve,host:t.host||{},props:l({},t.props||{}),url:null,handle:null,loading:!1,cancelled:!1};d.set(s,i);let o={update:r=>{var n;i.props=l(l({},i.props),r),(n=i.handle)==null||n.update(r)},unmount:()=>{d.get(s)===i&&y(s)},ready:null};return o.ready=z(s,i).then(()=>o,r=>{if(i.cancelled)return o;throw r}),o}function y(a){var s;let e=a&&a.jquery?a[0]:a,t=d.get(e);!t||(d.delete(e),t.cancelled=!0,(s=t.handle)==null||s.unmount(),t.handle=null)}async function z(a,e){var t;e.loading=!0;try{let s=await e.resolve(e.name);if(e.cancelled)return;s.css&&q(s.css);let i=await import(s.js);if(e.cancelled)return;if(typeof i.mount!="function")throw new Error(`Island "${e.name}" (${s.js}) does not export mount()`);(t=e.handle)==null||t.unmount(),e.handle=null;let o=e.props,r=await i.mount(a,{host:e.host,props:o,styles:s.css?[s.css]:[]});if(e.cancelled)return r.unmount();e.handle=r,e.url=s.js,e.props!==o&&r.update(e.props)}finally{e.loading=!1}}function q(a){if(document.head.querySelector(`link[rel="preload"][href="${CSS.escape(a)}"]`))return;let e=document.createElement("link");e.rel="preload",e.as="fetch",e.crossOrigin="anonymous",e.href=a,document.head.append(e)}function C(a){let e=a&&a.jquery?a[0]:a;if(!e||!e.appendChild)throw new Error("island: mount target is not an element");return e}var S="flow_launcher",A="frappe.flow.chat",c=document.currentScript,D=420,u=320,I=880,j=640,g=200,M=location.pathname.startsWith("/desk")?1035:45,p=class{constructor(){this.state=W(),this.make(),this.bind(),this.place(),this.state.open?this.open({focus:!1,slide:!1}):P()}make(){this.host=document.createElement("flow-launcher");let e=this.host.attachShadow({mode:"open"});e.innerHTML=`<style>${F}</style>
			<div class="panel" role="dialog" aria-label="Flow" inert>
				<div class="window"><slot></slot>${H}${K}</div>
				<div class="shield"></div>
				<div class="edge"></div>
			</div>`,this.panel=e.querySelector(".panel"),this.chat=document.createElement("div"),this.chat.inert=!0,this.host.append(this.chat),document.body.append(this.host);let t=document.createElement("style");t.textContent=R,document.head.append(t),O(document.documentElement,()=>this.sync_theme())}bind(){window.addEventListener("keydown",e=>this.toggle_by_key(e),!0),document.addEventListener("click",e=>{var t,s;(s=(t=e.target).closest)!=null&&s.call(t,"[data-flow-toggle]")&&this.toggle()}),document.addEventListener("focusin",e=>{this.host.contains(e.target)&&!this.host.contains(e.relatedTarget)&&(this.page_focus=e.relatedTarget)}),this.panel.querySelector(".edge").addEventListener("pointerdown",e=>this.resize_panel(e)),this.panel.querySelector(".reload").addEventListener("click",()=>location.reload()),this.panel.querySelector(".close").addEventListener("click",()=>this.minimize());for(let e of["dragover","drop"])this.panel.addEventListener(e,t=>{var s;t.defaultPrevented||!((s=t.dataTransfer)!=null&&s.types.includes("Files"))||(t.preventDefault(),t.dataTransfer.dropEffect="none")});window.addEventListener("resize",()=>this.place()),window.addEventListener("pagehide",()=>this.save())}open({focus:e=!0,slide:t=!0}={}){t&&this.slide(),this.state.open=!0,this.island||this.make_island(),this.panel.inert=this.chat.inert=!1,this.place(),this.save(),e&&this.island.ready.then(()=>this.focus_chat(),()=>this.panel.querySelector(".reload").focus())}focus_chat(){var s,i;if(!this.state.open)return;let e=(s=this.chat.querySelector(".frappe-island"))==null?void 0:s.shadowRoot,t=(i=this.chat_focus)!=null&&i.isConnected?this.chat_focus:e==null?void 0:e.querySelector("[contenteditable=true], textarea");t==null||t.focus({preventScroll:!0})}minimize(){let e=this.host.contains(document.activeElement);this.chat_focus=e?x():null,this.slide(),this.state.open=!1,this.panel.inert=this.chat.inert=!0,this.squeeze(),e&&this.focus_page(),this.save()}focus_page(){var e,t;(e=x())==null||e.blur(),(t=this.page_focus)!=null&&t.isConnected&&this.page_focus.focus({preventScroll:!0})}toggle(){this.state.open?this.minimize():this.open()}open_at(e){var t;if(e&&(this.asked=e,this.state.path=`/s/${e}`,(t=this.island)==null||t.update({path:this.state.path,asked:e})),!this.state.open)return this.open();this.save(),this.focus_chat()}toggle_by_key(e){let t=e.composedPath();!N(e)||t[0].isContentEditable&&!t.includes(this.host)||(e.preventDefault(),e.stopPropagation(),this.toggle())}make_island(){var t,s,i,o,r;let e=Boolean((t=window.frappe)==null?void 0:t.set_route);this.island=k(A,this.chat,{resolve:async()=>{var n;return await((n=window.frappe)==null?void 0:n._translations_loaded),{js:c.dataset.island,css:c.dataset.islandCss}},host:{locale:((i=(s=window.frappe)==null?void 0:s.boot)==null?void 0:i.lang)||document.documentElement.lang||"en",user:((r=(o=window.frappe)==null?void 0:o.session)==null?void 0:r.user)||null,base_url:location.origin,navigate:n=>e?frappe.set_route(n):location.assign(n)},props:{panel:e?"desk":"app",path:this.state.path,asked:this.asked,onClose:()=>this.minimize(),onNavigate:n=>{this.state.path=n,this.save()}}}),this.island.ready.then(()=>this.host.toggleAttribute("data-ready",!0),n=>{this.host.toggleAttribute("data-failed",!0),console.error("Flow could not start",n)})}sync_theme(){let e=document.documentElement.getAttribute("data-theme");e!=="light"&&e!=="dark"||(this.host.dataset.theme=e)}place(){if(!this.island)return;let e=this.dock_width(),t={left:innerWidth-e,top:0,width:e,height:innerHeight};for(let[s,i]of Object.entries(t))this.panel.style.setProperty(`--${s}`,`${i}px`);this.squeeze()}squeeze(){let e=this.dock_width(),t=this.state.open&&innerWidth-e>=I,s=document.documentElement;s.style.setProperty("--flow-dock-width",t?`${e}px`:""),s.toggleAttribute("data-flow-docked",t)}slide(){let e=document.documentElement;e.toggleAttribute("data-flow-sliding",!0),this.host.toggleAttribute("data-sliding",!0),clearTimeout(this.slide_timer),this.slide_timer=setTimeout(()=>{e.removeAttribute("data-flow-sliding"),this.host.removeAttribute("data-sliding")},g+50)}resize_panel(e){let t=this.dock_width(),s=e.clientX;this.track(e,i=>{let o=s-i.clientX;this.state.width=E(t+o,u,_()),this.place()},i=>{i&&this.save()})}track(e,t,s){if(e.button!==0)return;e.preventDefault();let i=e.currentTarget,[o,r]=[e.clientX,e.clientY],n=!1,m=h=>{n||(n=Math.hypot(h.clientX-o,h.clientY-r)>3),n&&t(h)},b=()=>{i.removeEventListener("pointermove",m),i.removeEventListener("lostpointercapture",b),this.panel.classList.remove("busy"),s(n)};i.setPointerCapture(e.pointerId),i.addEventListener("pointermove",m),i.addEventListener("lostpointercapture",b),this.panel.classList.add("busy")}dock_width(){return E(this.state.width||D,u,_())}save(){try{localStorage.setItem(S,JSON.stringify(this.state))}catch(e){}}};function P(){let a=window.requestIdleCallback||(t=>setTimeout(t,2e3)),e=()=>{for(let t of[c.dataset.island,c.dataset.islandCss]){if(!t)continue;let s=document.createElement("link");Object.assign(s,{rel:"prefetch",href:t}),document.head.append(s)}};document.readyState==="complete"?a(e):window.addEventListener("load",()=>a(e),{once:!0})}function N(a){return!(a.metaKey||a.ctrlKey)||a.altKey||a.shiftKey?!1:/^[!-~]$/.test(a.key)?a.key.toLowerCase()==="i":a.code==="KeyI"}function x(){var e;let a=document.activeElement;for(;(e=a==null?void 0:a.shadowRoot)!=null&&e.activeElement;)a=a.shadowRoot.activeElement;return a}function O(a,e){e(),new MutationObserver(e).observe(a,{attributes:!0,attributeFilter:["data-theme"]})}function _(){return Math.max(u,innerWidth-I)}function E(a,e,t){return Math.min(Math.max(a,e),t)}function W(){try{return JSON.parse(localStorage.getItem(S))||{}}catch(a){return{}}}var H=`<div class="skeleton" aria-hidden="true">
	<div class="bar"><i style="width: 40%"></i><b></b><b></b><b></b></div>
	<div class="composer"><i style="width: 25%"></i></div>
</div>`,K=`<div class="failed" role="alert">
	<p>Flow could not start.</p>
	<div><button class="reload">Reload page</button><button class="close">Close</button></div>
</div>`,f=`${g}ms cubic-bezier(0.2, 0, 0, 1)`,R=`@media screen {
	html[data-flow-docked] { margin-right: var(--flow-dock-width); }
}
html:is([data-flow-docked], [data-flow-sliding]) .w-screen { width: 100%; }
@media (prefers-reduced-motion: no-preference) {
	html[data-flow-sliding] { transition: margin-right ${f}; }
}`,F=`
/* var(--*) are the page's design tokens; the fallbacks serve apps that lack them */
/* a modal overlay in the chat (a menu, a dialog) turns the page's pointer events off; the panel
   follows the page, as the chat's own layer turns them back on */
:host { all: initial; pointer-events: inherit; }
@media print { :host { display: none; } }
.panel { position: fixed; z-index: ${M}; box-sizing: border-box; }
.panel { left: var(--left); top: var(--top); width: var(--width); height: var(--height); }
.panel[inert] { visibility: hidden; transform: translateX(100%); }
/* closing, it stays in view until it is out */
@media (prefers-reduced-motion: no-preference) {
	:host([data-sliding]) .panel { transition: transform ${f}; }
	:host([data-sliding]) .panel[inert] { transition: transform ${f}, visibility 0s ${g}ms; }
}
.window {
	background: var(--surface-base, #fff);
	color: var(--ink-gray-9, #0f0f0f);
	border: 1px solid var(--outline-elevation-2, rgba(128, 128, 128, 0.25));
	border-radius: var(--radius-6, 12px);
	box-shadow: var(--elevation-md, 0 0 1.5px rgba(0, 0, 0, 0.15), 0 0 6px 2px rgba(0, 0, 0, 0.04), 0 6px 12px -2px rgba(0, 0, 0, 0.08));
	font: var(--font-weight-medium, 500) var(--text-sm, 13px)/1 InterVariable, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
:host([data-theme="dark"]) .window {
	background: var(--surface-base, #171717);
	color: var(--ink-gray-9, #f8f8f8);
}
/* flat beside the page, as Desk's sidebar is: a line on the edge toward the page, which the grip
   sticks out of to be easy to grab */
.window {
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	width: 100%;
	height: 100%;
	overflow: hidden;
	border-width: 0 0 0 1px;
	border-color: var(--outline-gray-1, rgba(128, 128, 128, 0.2));
	border-radius: 0;
	box-shadow: none;
}
/* the chat's own fixed layers (its toasts, a menu's backdrop, a sub-agent's sheet) place against
   the panel and not the page; its dialogs sit in the top layer, over the page */
.window { position: relative; contain: layout; }
/* after 300 ms, as Desk's island pages: a chat that is quicker never flashes it */
.skeleton { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: space-between; }
.panel:not([inert]) .skeleton { animation: skeleton-in 150ms ease-out 300ms backwards; }
@keyframes skeleton-in { from { opacity: 0; } }
:host([data-ready]) .skeleton { display: none; }
.skeleton i, .skeleton b { display: block; height: 12px; border-radius: 6px; background: var(--skeleton-bg, var(--surface-gray-3, rgba(128, 128, 128, 0.16))); }
.skeleton b { width: 16px; height: 16px; border-radius: 4px; }
.skeleton .bar { display: flex; align-items: center; gap: 16px; height: 48px; padding: 0 12px; box-sizing: border-box; }
.skeleton .bar i { margin-right: auto; }
.skeleton .composer { height: 124px; margin: 20px; padding: 22px 14px; box-sizing: border-box; border-radius: var(--radius-7, 16px); background: var(--surface-gray-1, rgba(128, 128, 128, 0.06)); }
.failed { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 0 20px; color: var(--ink-gray-6, #7c7c7c); line-height: 1.5; }
.failed p { margin: 0; }
.failed div { display: flex; gap: 8px; }
.failed button { height: 28px; padding: 0 12px; border: 0; border-radius: var(--radius, 8px); font: inherit; cursor: pointer; background: var(--surface-gray-2, rgba(128, 128, 128, 0.12)); color: var(--ink-gray-8, #383838); }
.failed button:hover { background: var(--surface-gray-3, rgba(128, 128, 128, 0.2)); }
.failed .reload { background: var(--surface-gray-9, #171717); color: var(--ink-base, #fff); }
.failed .reload:hover { background: var(--surface-gray-8, #383838); }
:host([data-failed]) .skeleton { display: none; }
:host([data-failed]) .failed { display: flex; }
@media (prefers-reduced-motion: no-preference) {
	.skeleton :is(i, b) { animation: pulse 1.5s ease-in-out infinite; }
}
@keyframes pulse { 50% { opacity: 0.5; } }
::slotted(div) { flex: 1; min-height: 0; }
.shield { position: absolute; inset: 0; display: none; }
.busy .shield { display: block; }
.edge { position: absolute; top: 0; bottom: 0; left: -4px; width: 8px; cursor: ew-resize; touch-action: none; }
@media (max-width: ${j-1}px) {
	.panel { inset: 0; width: auto; height: auto; }
	.window { border-width: 0; }
	.edge { display: none; }
}
`;if(window.top===window){let a=new p;window.flow={toggle:()=>a.toggle(),open:({session:e}={})=>a.open_at(e)}}})();
//# sourceMappingURL=flow_launcher.bundle.4OJYS4AM.js.map
