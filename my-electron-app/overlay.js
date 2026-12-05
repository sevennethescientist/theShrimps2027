import './pet-animation.mjs';
const pet=document.querySelector('#overlay-pet'),status=document.querySelector('#overlay-status'),pause=document.querySelector('#overlay-pause');
function render(value){if(!value)return;pet.setState(value.state,{reducedMotion:value.reducedMotion});status.textContent=(value.demo?'Preview · ':'')+value.label;pause.textContent=value.tracking?'Ⅱ':'▶';pause.title=value.tracking?'Pause camera':'Start camera';pause.setAttribute('aria-label',pause.title);}
window.desktop?.onState(render);window.desktop?.getSnapshot().then(render);
document.querySelector('#overlay-settings').onclick=()=>window.desktop?.showDashboard();
document.querySelector('#overlay-hide').onclick=()=>window.desktop?.hideOverlay();
pause.onclick=()=>window.desktop?.toggleCamera();
