const assets=new Map();
async function loadArt(name){
  if(!assets.has(name))assets.set(name,fetch(`assets/optimized/${name}.svg`).then(async response=>{
    if(!response.ok)throw new Error('Pet artwork could not load.');
    return response.text();
  }));
  const xml=new DOMParser().parseFromString(await assets.get(name),'image/svg+xml');
  if(xml.querySelector('parsererror'))throw new Error('The pet artwork is invalid.');
  const svg=document.importNode(xml.documentElement,true);
  // Only local supplied artwork is loaded. Strip executable/external content defensively.
  svg.querySelectorAll('script,foreignObject').forEach(node=>node.remove());
  for(const node of svg.querySelectorAll('*'))for(const attr of [...node.attributes]){
    if(attr.name.toLowerCase().startsWith('on'))node.removeAttribute(attr.name);
    if(attr.localName==='href'&&!attr.value.startsWith('#')&&!attr.value.startsWith('data:image/png;base64,'))node.removeAttributeNS(attr.namespaceURI,attr.localName);
  }
  svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  return svg;
}
class PosturePet extends HTMLElement{
  constructor(){super();this.attachShadow({mode:'open'});this.mode='idle';this.reduce=false;}
  connectedCallback(){if(!this.started){this.started=true;this.initialize();}}
  async initialize(){
    this.shadowRoot.innerHTML=`<style>
      :host{display:block;position:relative;aspect-ratio:1;isolation:isolate}
      .layer{position:absolute;inset:0;transition:opacity 1000ms ease;will-change:opacity}
      .shrimp{opacity:0}.seahorse{opacity:1}.shrimp-active .shrimp{opacity:1}.shrimp-active .seahorse{opacity:0}
      .bubbles{position:absolute;inset:8%;overflow:hidden;border-radius:50%;pointer-events:none}
      i{position:absolute;border:1px solid #b8f3ed77;width:7px;height:7px;border-radius:50%;bottom:6%;left:23%;animation:bubble 6s linear infinite}
      i:nth-child(2){left:77%;animation-delay:-2s;width:5px;height:5px}i:nth-child(3){left:65%;animation-delay:-4s;width:9px;height:9px}
      .reduce *{animation:none!important;transition:none!important}
      @keyframes bubble{0%{transform:translateY(0);opacity:0}15%{opacity:.55}85%{opacity:.25}100%{transform:translateY(-180px);opacity:0}}
      @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
    </style><div class="scene"><div class="layer seahorse"></div><div class="layer shrimp"></div><div class="bubbles" aria-hidden="true"><i></i><i></i><i></i></div></div>`;
    try{
      await Promise.all(['seahorse','shrimp'].map(async name=>{
        const holder=this.shadowRoot.querySelector('.'+name),inner=holder.attachShadow({mode:'open'});
        const svg=await loadArt(name);inner.append(svg);
        const style=document.createElement('style');
        const creature=name==='seahorse'?'#Layer_10':'#SHRIMP';
        style.textContent=`svg{width:100%;height:100%;display:block} ${creature},#Layer_11{transform-box:view-box;transform-origin:52% 54%;animation:swim 4800ms ease-in-out infinite;transition:transform 1000ms cubic-bezier(.3,0,.2,1),filter 1000ms ease} :host([data-exit]) ${creature},:host([data-exit]) #Layer_11{animation:none;transform:translate(4px,5px) rotate(17deg) scale(.77);filter:blur(.7px)} :host([data-enter]) ${creature},:host([data-enter]) #Layer_11{animation:none;transform:translate(-3px,3px) rotate(-12deg) scale(.88)} :host([data-reduced]) ${creature},:host([data-reduced]) #Layer_11{animation:none;transition:none} @keyframes swim{0%,100%{transform:translateY(0) rotate(-.8deg)}50%{transform:translateY(-2.5px) rotate(.8deg)}} @media(prefers-reduced-motion:reduce){${creature},#Layer_11{animation:none;transition:none}}`;
        inner.append(style);
      }));
      this.dataset.ready='true';this.applyState();this.dispatchEvent(new Event('pet-ready'));
    }catch(error){this.setAttribute('aria-label','Pet artwork unavailable');this.dispatchEvent(new CustomEvent('pet-error',{detail:error.message,bubbles:true,composed:true}));}
  }
  setState(state,{reducedMotion=false}={}){this.mode=state;this.reduce=reducedMotion;this.applyState();}
  applyState(){
    const scene=this.shadowRoot.querySelector('.scene');if(!scene)return;
    const shrimp=this.mode==='slouching';scene.classList.toggle('shrimp-active',shrimp);scene.classList.toggle('reduce',this.reduce);
    this.dataset.state=this.mode;this.setAttribute('role','img');this.setAttribute('aria-label',shrimp?'Your pet has curled into a shrimp. Time for a posture check.':'Your seahorse companion is swimming in its aquarium.');
    this.shadowRoot.querySelector('.seahorse').toggleAttribute('data-exit',shrimp);
    this.shadowRoot.querySelector('.shrimp').toggleAttribute('data-enter',!shrimp);
    for(const holder of this.shadowRoot.querySelectorAll('.layer'))holder.toggleAttribute('data-reduced',this.reduce);
  }
}
if(!customElements.get('posture-pet'))customElements.define('posture-pet',PosturePet);
