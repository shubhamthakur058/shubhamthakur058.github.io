(() => {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const htmlEl = document.documentElement;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const themeToggle = document.getElementById('themeToggle');
  const themeIcon = document.getElementById('themeIcon');
  const menuToggle = document.getElementById('menuToggle');
  const navLinks = document.getElementById('navLinks');

  let sceneApi = null;
  let aws3dApi = null;
  let waveApi = null;

  /* -------------------------------------------------------------
     0. Single Active WebGL Viewport Coordinator (max 1 context)
  ------------------------------------------------------------- */
  const webglManager = (() => {
    const stages = new Map();
    let activeId = null;

    function pickNext() {
      if (document.hidden) return null;
      let bestId = null;
      let bestRatio = 0;
      stages.forEach((entry, id) => {
        if (entry.visible && entry.enabled && entry.ratio >= bestRatio) {
          bestRatio = entry.ratio;
          bestId = id;
        }
      });
      return bestId;
    }

    function reconcile() {
      const nextId = pickNext();
      if (nextId === activeId) return;
      if (activeId && stages.has(activeId)) {
        stages.get(activeId).deactivate();
      }
      activeId = nextId;
      if (activeId && stages.has(activeId)) {
        stages.get(activeId).activate();
      }
    }

    function syncRects() {
      const vh = window.innerHeight || 768;
      stages.forEach((entry) => {
        if (!entry.el) return;
        const r = entry.el.getBoundingClientRect();
        const visiblePx = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
        entry.visible = visiblePx > 0 && !entry.el.hidden;
        entry.ratio = r.height > 0 ? visiblePx / r.height : 0;
      });
    }

    document.addEventListener('visibilitychange', reconcile);
    window.addEventListener('scroll', () => {
      syncRects();
      reconcile();
    }, { passive: true });

    return {
      register(id, el, { activate, deactivate, enabled = true }) {
        const entry = { el, visible: false, ratio: 0, enabled, activate, deactivate };
        stages.set(id, entry);
        syncRects();
        if ('IntersectionObserver' in window && el) {
          const obs = new IntersectionObserver(
            (entries) => {
              const e = entries[0];
              entry.visible = Boolean(e?.isIntersecting) && !el.hidden;
              entry.ratio = e?.intersectionRatio || 0;
              reconcile();
            },
            { threshold: [0, 0.15, 0.4] }
          );
          obs.observe(el);
        }
        reconcile();
      },
      setEnabled(id, flag) {
        const entry = stages.get(id);
        if (!entry) return;
        entry.enabled = flag;
        reconcile();
      },
      reconcile,
    };
  })();

  /* -------------------------------------------------------------
     1. Theme Persistence & Switcher
  ------------------------------------------------------------- */
  function applyTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    htmlEl.setAttribute('data-theme', next);
    localStorage.setItem('st-v2-theme', next);
    if (themeIcon) themeIcon.textContent = next === 'light' ? '☾' : '☀';
    if (themeMeta) themeMeta.setAttribute('content', next === 'light' ? '#F9F8F6' : '#080808');
    if (sceneApi) sceneApi.setTheme(next);
    if (aws3dApi) aws3dApi.setTheme(next);
    if (waveApi) waveApi.setTheme(next);
  }

  applyTheme(localStorage.getItem('st-v2-theme') || 'dark');

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const current = htmlEl.getAttribute('data-theme');
      applyTheme(current === 'light' ? 'dark' : 'light');
    });
  }

  /* -------------------------------------------------------------
     2. Left Side Drawer & Active Section Spy
  ------------------------------------------------------------- */
  const sideDrawer = document.getElementById('sideDrawer');
  const drawerBackdrop = document.getElementById('drawerBackdrop');
  const drawerCloseBtn = document.getElementById('drawerCloseBtn');

  function setDrawerOpen(open) {
    if (!sideDrawer || !menuToggle) return;
    sideDrawer.classList.toggle('is-open', open);
    sideDrawer.setAttribute('aria-hidden', String(!open));
    menuToggle.setAttribute('aria-expanded', String(open));
    if (drawerBackdrop) drawerBackdrop.hidden = !open;
  }

  if (menuToggle && sideDrawer) {
    menuToggle.addEventListener('click', () => {
      const next = !sideDrawer.classList.contains('is-open');
      setDrawerOpen(next);
    });
    if (drawerCloseBtn) drawerCloseBtn.addEventListener('click', () => setDrawerOpen(false));
    if (drawerBackdrop) drawerBackdrop.addEventListener('click', () => setDrawerOpen(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sideDrawer.classList.contains('is-open')) setDrawerOpen(false);
    });
    sideDrawer.querySelectorAll('#drawerNav a').forEach((link) => {
      link.addEventListener('click', () => setDrawerOpen(false));
    });
    sideDrawer.querySelectorAll('[data-drawer-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-drawer-action');
        setDrawerOpen(false);
        if (action === 'deploy') document.getElementById('deployBtn')?.click();
        if (action === 'incident') document.getElementById('simulateIncidentBtn')?.click();
      });
    });
  }

  // Optional background demo switcher (?bg=1, ?bg=2, ?bg=3)
  const bgParam = new URLSearchParams(window.location.search).get('bg');
  if (bgParam && ['1', '2', '3'].includes(bgParam)) {
    const applyDemoBg = () => {
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';
      const overlay = isLight
        ? 'linear-gradient(180deg, rgba(249, 248, 246, 0.8) 0%, rgba(249, 248, 246, 0.85) 50%, rgba(249, 248, 246, 0.88) 100%)'
        : 'linear-gradient(180deg, rgba(8, 8, 8, 0.56) 0%, rgba(8, 8, 8, 0.7) 50%, rgba(8, 8, 8, 0.76) 100%)';
      document.body.style.backgroundImage = `${overlay}, url("assets/bg-demo-${bgParam}.jpg")`;
    };
    applyDemoBg();
    document.getElementById('themeToggle')?.addEventListener('click', () => setTimeout(applyDemoBg, 0));
  }

  // Custom Champagne Gold circle cursor (desktop fine-pointer only)
  const cursorRing = document.getElementById('cursorRing');
  const cursorDot = document.getElementById('cursorDot');
  const isDesktopPointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (cursorRing && cursorDot && !prefersReducedMotion && isDesktopPointer) {
    let mouseX = -100;
    let mouseY = -100;
    let ringX = -100;
    let ringY = -100;
    let cursorVisible = false;

    document.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      cursorDot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
      if (!cursorVisible) {
        cursorVisible = true;
        ringX = mouseX;
        ringY = mouseY;
        cursorRing.classList.add('is-active');
        cursorDot.classList.add('is-active');
      }
      const interactive = e.target.closest('a, button, input, textarea, .card');
      cursorRing.classList.toggle('is-hovering', Boolean(interactive));
    }, { passive: true });

    document.addEventListener('mouseleave', () => {
      cursorVisible = false;
      cursorRing.classList.remove('is-active');
      cursorDot.classList.remove('is-active');
    });

    function animateCursor() {
      ringX += (mouseX - ringX) * 0.18;
      ringY += (mouseY - ringY) * 0.18;
      cursorRing.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
      requestAnimationFrame(animateCursor);
    }
    requestAnimationFrame(animateCursor);
  }

  // Lenis smooth scroll (desktop fine-pointer only, disabled on touch & reduced motion)
  let lenisInstance = null;
  if (typeof window.Lenis !== 'undefined' && !prefersReducedMotion && isDesktopPointer) {
    lenisInstance = new window.Lenis({
      lerp: 0.08,
      wheelMultiplier: 0.95,
      smoothWheel: true,
    });
    if (typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined') {
      window.gsap.registerPlugin(window.ScrollTrigger);
      lenisInstance.on('scroll', window.ScrollTrigger.update);
      window.gsap.ticker.add((time) => {
        lenisInstance.raf(time * 1000);
      });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      function lenisRaf(time) {
        lenisInstance.raf(time);
        requestAnimationFrame(lenisRaf);
      }
      requestAnimationFrame(lenisRaf);
    }
  }

  // Ensure clicking Home / brand / Back to top always scrolls smoothly to top
  document.querySelectorAll('a[href="#top"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      e.preventDefault();
      if (sideDrawer?.classList.contains('is-open')) setDrawerOpen(false);
      if (lenisInstance) {
        lenisInstance.scrollTo(0);
      } else {
        window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      }
      document.querySelectorAll('#navLinks a, #drawerNav a').forEach((a) => {
        a.classList.toggle('is-active', a.getAttribute('href') === '#top');
      });
    });
  });

  // Route section hash links through Lenis when active so scroll-margin offset is respected
  document.querySelectorAll('a[href^="#"]:not([href="#top"])').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const hash = anchor.getAttribute('href');
      if (!hash || hash.length < 2) return;
      const targetEl = document.querySelector(hash);
      if (!targetEl) return;
      if (lenisInstance) {
        e.preventDefault();
        lenisInstance.scrollTo(targetEl, { offset: -68 });
      }
    });
  });

  const spyTargets = ['hero', 'about', 'projects', 'infrastructure', 'experience', 'skills', 'certifications', 'contact']
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if (spyTargets.length && 'IntersectionObserver' in window) {
    const spyObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const href = entry.target.id === 'hero' ? '#top' : `#${entry.target.id}`;
          document.querySelectorAll('#navLinks a, #drawerNav a').forEach((a) => {
            a.classList.toggle('is-active', a.getAttribute('href') === href);
          });
        });
      },
      { rootMargin: '-35% 0px -55% 0px' }
    );
    spyTargets.forEach((el) => spyObserver.observe(el));
  }

  /* -------------------------------------------------------------
     3. Resume File Availability Check
  ------------------------------------------------------------- */
  const resumeBtns = [
    document.getElementById('navResumeBtn'),
    document.getElementById('downloadResumeBtn'),
    document.getElementById('drawerResumeBtn'),
  ].filter(Boolean);

  fetch('assets/Shubham_Thakur_Resume.pdf', { method: 'HEAD' })
    .then((res) => {
      if (!res.ok) resumeBtns.forEach((btn) => { btn.hidden = true; });
    })
    .catch(() => {
      // Keep link visible on file:// where fetch HEAD may throw, or if offline
    });

  /* -------------------------------------------------------------
     4. Terminal Bar Interactive Commands
  ------------------------------------------------------------- */
  const terminalForm = document.getElementById('terminalForm');
  const terminalInput = document.getElementById('terminalInput');
  const terminalOutput = document.getElementById('terminalOutput');
  const cmdResponses = {
    skills:
      '[stack] AWS (EC2, VPC, S3, CloudFront, Route 53, IAM, RDS, ALB/ASG) | Docker & Kubernetes | Terraform, Jenkins & GitHub Actions | Prometheus, Grafana, Loki',
    finops:
      '[finops-audit] Evaluated 9+ instances across 3 AWS accounts — identified ~29–36% estimated potential monthly savings via rightsizing and EBS gp3/snapshot cleanup.',
    projects:
      '[projects] 1) DuoOps AI-SRE (duoops.com)  2) Jenkins+SonarQube+S3  3) Three-Tier K8s Stack (kubestarter)  4) Modular AWS Terraform (Terraform-eg)',
    certs:
      '[credentials] AWS Cloud Practitioner Essentials (Completed, Dec 2026) · AWS Solutions Architect Associate SAA-C03 (In Progress)',
    help:
      '[commands] skills | finops | projects | certs | clear',
  };

  function runTerminalCmd(raw) {
    const cmd = (raw || '').trim().toLowerCase();
    if (!terminalOutput) return;
    if (!cmd || cmd === 'clear') {
      terminalOutput.hidden = true;
      terminalOutput.textContent = '';
      if (terminalInput && cmd === 'clear') terminalInput.value = '';
      return;
    }
    const reply =
      cmdResponses[cmd] ||
      `[info] Unknown command "${cmd}". Try: skills, finops, projects, certs, help, or clear.`;
    terminalOutput.textContent = `$ ${cmd}\n${reply}`;
    terminalOutput.hidden = false;
  }

  if (terminalForm && terminalInput) {
    terminalForm.addEventListener('submit', (e) => {
      e.preventDefault();
      runTerminalCmd(terminalInput.value);
    });
  }

  document.querySelectorAll('.t-chip[data-cmd]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const cmd = chip.getAttribute('data-cmd') || '';
      if (terminalInput) terminalInput.value = cmd;
      runTerminalCmd(cmd);
    });
  });

  /* -------------------------------------------------------------
     5. DuoOps Pipeline in Depth (3D Glass Panels + Alert Card)
  ------------------------------------------------------------- */
  const duoSectionEl = document.querySelector('.featured-duo');
  const duoDepthTrack = document.getElementById('duoDepthTrack');
  const duoStagesEl = document.getElementById('duoStages');
  const duoConsoleEl = document.getElementById('duoConsole');
  const duoAlertChips = document.getElementById('duoAlertChips');

  const duoStageOrder = ['intake', 'diag', 'telemetry', 'ai', 'rca', 'report'];
  const duoDetails = {
    intake:
      '[pipeline://duoops/01-intake] Normalizes Grafana, Prometheus, Datadog, and K8s alerts into a unified schema with severity classification.',
    diag:
      '[pipeline://duoops/02-diagnostics] Runs safe, read-only pod describe, event snapshots, and deployment rollout state checks.',
    telemetry:
      '[pipeline://duoops/03-telemetry] Queries Prometheus PromQL spikes, Loki container error bursts, and Tempo slow span traces.',
    ai:
      '[pipeline://duoops/04-ai-analysis] Correlates timeline anomalies across telemetry streams using deterministic rules + LLM reasoning.',
    rca:
      '[pipeline://duoops/05-rca-proof] Ranks probable root-cause hypotheses with attached metric and log evidence snippets.',
    report:
      '[pipeline://duoops/06-human-fix] Proposes validated remediation & rollback commands requiring explicit human approval before execution.',
  };

  const duoAlertEnrichment = [
    ['Severity: High'],
    ['Severity: High', 'K8s: 3x CrashLoops'],
    ['Severity: High', 'K8s: 3x CrashLoops', 'PromQL: Mem 99%'],
    ['Severity: High', 'K8s: 3x CrashLoops', 'PromQL: Mem 99%', 'LLM: Correlated'],
    ['Severity: High', 'PromQL: Mem 99%', 'RCA: 256Mi Limit Hit'],
    ['RCA: 256Mi Limit Hit', 'Fix: Bump 512Mi (Human Approval)'],
  ];

  let activeDuoIdx = 0;
  let duoManualLockUntil = 0;
  const glassPanels = duoDepthTrack ? Array.from(duoDepthTrack.querySelectorAll('.duo-glass-panel')) : [];

  function positionGlassPanels(focusIdx) {
    glassPanels.forEach((panel, idx) => {
      const offset = idx - focusIdx;
      let tx = offset * 226;
      let scale = 1;
      let op = 1;
      if (offset < 0) {
        // Stack/compress completed stages neatly on the left without clipping off-screen
        tx = -220 + (offset + 1) * 34;
        scale = Math.max(0.8, 0.9 - Math.abs(offset) * 0.03);
        op = Math.max(0.38, 0.68 - Math.abs(offset) * 0.08);
      } else if (offset > 0) {
        tx = offset * 226;
        scale = Math.max(0.88, 1 - offset * 0.04);
        op = Math.max(0.48, 1 - offset * 0.16);
      }
      const tz = Math.max(2, 42 - Math.abs(offset) * 10);
      const ry = Math.max(-18, Math.min(18, -offset * 6));
      panel.style.transform = `translate3d(${tx}px, 0px, ${tz}px) rotateY(${ry}deg) scale(${scale})`;
      panel.style.zIndex = String(10 - Math.abs(offset));
      panel.style.opacity = String(op);
      panel.classList.toggle('is-active', idx === focusIdx);
    });
  }

  function selectDuoStage(idx, fromClick = false) {
    const clamped = Math.max(0, Math.min(duoStageOrder.length - 1, idx));
    activeDuoIdx = clamped;
    if (fromClick) duoManualLockUntil = performance.now() + 2600;

    const key = duoStageOrder[clamped];
    if (duoStagesEl) {
      duoStagesEl.querySelectorAll('.duo-stage').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-stage') === key);
      });
    }
    if (duoConsoleEl) {
      const text = duoDetails[key] || duoDetails.intake;
      const splitAt = text.indexOf(']') + 1;
      duoConsoleEl.innerHTML = `<span class="gold">${text.slice(0, splitAt)}</span>${text.slice(splitAt)}`;
    }
    if (duoAlertChips) {
      const chips = duoAlertEnrichment[clamped] || duoAlertEnrichment[0];
      duoAlertChips.innerHTML = chips.map((c) => `<span>${c}</span>`).join('');
    }
    if (glassPanels.length && !prefersReducedMotion) {
      positionGlassPanels(clamped);
    }
  }

  selectDuoStage(0, false);

  if (duoStagesEl) {
    duoStagesEl.querySelectorAll('.duo-stage').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = duoStageOrder.indexOf(btn.getAttribute('data-stage') || 'intake');
        selectDuoStage(idx, true);
      });
    });
  }

  glassPanels.forEach((panel) => {
    panel.addEventListener('click', () => {
      const idx = Number(panel.getAttribute('data-idx') || 0);
      selectDuoStage(idx, true);
    });
  });

  // Auto-advance DuoOps stages smoothly when idle (pauses on hover/click)
  const duoDepthStage = document.getElementById('duoDepthStage');
  if (!prefersReducedMotion && duoStageOrder?.length && typeof selectDuoStage === 'function') {
    let duoAutoIdx = 0;
    let duoPaused = false;
    const pauseDuo = () => { duoPaused = true; };
    const resumeDuo = () => { duoPaused = false; };
    duoDepthStage?.addEventListener('mouseenter', pauseDuo);
    duoDepthStage?.addEventListener('mouseleave', resumeDuo);
    duoStagesEl?.addEventListener('mouseenter', pauseDuo);
    duoStagesEl?.addEventListener('mouseleave', resumeDuo);
    setInterval(() => {
      if (duoPaused || document.hidden) return;
      duoAutoIdx = (duoAutoIdx + 1) % duoStageOrder.length;
      selectDuoStage(duoAutoIdx, false);
    }, 2600);
  }

  /* -------------------------------------------------------------
     6. Skills Category Filter
  ------------------------------------------------------------- */
  const filterBtns = document.querySelectorAll('.filter-pill[data-filter]');
  const skillCards = document.querySelectorAll('#skillsGrid .skill-card');

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      filterBtns.forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      const filter = btn.getAttribute('data-filter');
      skillCards.forEach((card) => {
        const match = filter === 'all' || card.getAttribute('data-category') === filter;
        card.hidden = !match;
      });
    });
  });

  /* -------------------------------------------------------------
     6b. Interactive AWS VPC & Kubernetes Architecture Inspector
  ------------------------------------------------------------- */
  const tabAwsBtn = document.getElementById('tabAwsBtn');
  const tabK8sBtn = document.getElementById('tabK8sBtn');
  const archAwsPanel = document.getElementById('archAwsPanel');
  const archK8sPanel = document.getElementById('archK8sPanel');

  if (tabAwsBtn && tabK8sBtn && archAwsPanel && archK8sPanel) {
    const switchArchTab = (tab) => {
      const isAws = tab === 'aws';
      tabAwsBtn.classList.toggle('is-active', isAws);
      tabK8sBtn.classList.toggle('is-active', !isAws);
      tabAwsBtn.setAttribute('aria-selected', String(isAws));
      tabK8sBtn.setAttribute('aria-selected', String(!isAws));
      archAwsPanel.hidden = !isAws;
      archK8sPanel.hidden = isAws;
    };
    tabAwsBtn.addEventListener('click', () => switchArchTab('aws'));
    tabK8sBtn.addEventListener('click', () => switchArchTab('k8s'));
  }

  const AWS_DETAILS = {
    igw: {
      badge: 'EDGE · NETWORKING',
      title: 'Internet Gateway (IGW)',
      desc: 'Horizontally scaled VPC component enabling bidirectional traffic between public subnet resources (ALB & NAT Gateway) and the internet.',
      meta: 'Route: 0.0.0.0/0 → igw-id (Public Subnet Route Table)',
    },
    vpc: {
      badge: 'ISOLATED NETWORK',
      title: 'Amazon VPC (10.0.0.0/16)',
      desc: 'Logically isolated virtual network containing public and private subnets across multiple Availability Zones for fault tolerance.',
      meta: 'CIDR: 10.0.0.0/16 · Multi-AZ Subnets + Security Groups',
    },
    'public-subnet': {
      badge: 'PUBLIC TIER',
      title: 'Public Subnet (10.0.1.0/24)',
      desc: 'Hosts internet-facing resources with a route to the Internet Gateway, keeping application compute and databases isolated behind it.',
      meta: 'Components: Application Load Balancer & NAT Gateway',
    },
    alb: {
      badge: 'LAYER 7 LOAD BALANCER',
      title: 'Application Load Balancer (ALB)',
      desc: 'Terminates HTTPS/TLS traffic, routes paths to target groups, and runs continuous health checks across EC2 instances.',
      meta: 'Ingress: HTTPS (443) → Target Group HTTP (Private EC2)',
    },
    nat: {
      badge: 'OUTBOUND EGRESS',
      title: 'NAT Gateway',
      desc: 'Allows private subnet EC2 instances to pull OS/package updates from the internet while blocking unsolicited inbound internet connections.',
      meta: 'Placed in Public Subnet · Elastic IP attached',
    },
    'private-subnet': {
      badge: 'PRIVATE TIER',
      title: 'Private Subnet (10.0.2.0/24)',
      desc: 'No direct route to the Internet Gateway. Houses backend EC2 instances and Amazon RDS for defense-in-depth security.',
      meta: 'Route: 0.0.0.0/0 → nat-gateway-id',
    },
    asg: {
      badge: 'ELASTIC SCALING',
      title: 'Auto Scaling Group (ASG)',
      desc: 'Automatically launches or terminates EC2 instances across Availability Zones using CPU target-tracking policies and Launch Templates.',
      meta: 'Policy: Target Tracking (CPU) · Multi-AZ Balanced',
    },
    ec2: {
      badge: 'COMPUTE LAYER',
      title: 'Amazon EC2 Instances',
      desc: 'Stateless application servers behind the ALB inside private subnets, bootstrapped via Launch Templates and user_data scripts.',
      meta: 'Security Group: Accepts traffic only from ALB Security Group',
    },
    rds: {
      badge: 'MANAGED DATABASE',
      title: 'Amazon RDS (MySQL / MariaDB)',
      desc: 'Managed relational database in private subnets with automated backups, patching, and Multi-AZ standby failover option.',
      meta: 'Security Group: Port 3306 open only to EC2 App Security Group',
    },
    s3: {
      badge: 'OBJECT STORAGE',
      title: 'Amazon S3',
      desc: 'Stores static React builds, deployment artifacts, and backups with CloudFront CDN edge delivery and lifecycle policies.',
      meta: 'Access: Private VPC / IAM Role + OAC for CloudFront',
    },
  };

  const K8S_DETAILS = {
    'control-plane': {
      badge: 'CONTROL PLANE',
      title: 'Kubernetes Control Plane',
      desc: 'Manages cluster desired state via etcd, schedules pods onto healthy worker nodes, and reconciles deployments continuously.',
      meta: 'Components: kube-apiserver · kube-scheduler · controller-manager · etcd',
    },
    ingress: {
      badge: 'TRAFFIC ENTRY',
      title: 'Ingress Controller',
      desc: 'Routes external HTTP/HTTPS requests by host and URL path into internal ClusterIP Services with TLS termination.',
      meta: 'Flow: External Request → Ingress → Backend/Frontend Service',
    },
    service: {
      badge: 'SERVICE DISCOVERY',
      title: 'Kubernetes Services',
      desc: 'Provides stable virtual IPs and DNS names that load-balance traffic across ephemeral Pods matching label selectors.',
      meta: 'Types: ClusterIP (internal) · NodePort / LoadBalancer (external)',
    },
    deployment: {
      badge: 'SCALING & ROLLOUTS',
      title: 'Deployments & HPA',
      desc: 'Manages zero-downtime rolling updates and scales Pod replicas (2–5) automatically at 70% CPU utilization via HorizontalPodAutoscaler.',
      meta: 'Config: ConfigMaps + Secrets + Liveness/Readiness Probes',
    },
    worker: {
      badge: 'WORKER NODES',
      title: 'Kubernetes Worker Nodes',
      desc: 'Compute hosts running kubelet, kube-proxy, and containerd runtime to execute application and database Pods across nodes.',
      meta: 'Runtime: containerd · Multi-stage Docker images',
    },
    pod: {
      badge: 'WORKLOAD UNITS',
      title: 'Pods & Persistent Volumes',
      desc: 'Smallest deployable units running React frontend, Spring Boot API, and MariaDB backed by PersistentVolumeClaims (PVC).',
      meta: 'Storage: PVC retains MariaDB state across Pod restarts',
    },
  };

  function bindInspector(attr, details, ids) {
    const btns = document.querySelectorAll(`[${attr}]`);
    const badge = document.getElementById(ids.badge);
    const title = document.getElementById(ids.title);
    const desc = document.getElementById(ids.desc);
    const meta = document.getElementById(ids.meta);
    if (!btns.length || !badge || !title || !desc || !meta) return;

    btns.forEach((btn) => {
      const update = () => {
        const item = details[btn.getAttribute(attr)];
        if (!item) return;
        btns.forEach((b) => b.classList.remove('is-selected'));
        btn.classList.add('is-selected');
        badge.textContent = item.badge;
        title.textContent = item.title;
        desc.textContent = item.desc;
        meta.textContent = item.meta;
      };
      btn.addEventListener('mouseenter', update);
      btn.addEventListener('focus', update);
      btn.addEventListener('click', update);
    });
  }

  bindInspector('data-aws', AWS_DETAILS, { badge: 'awsInfoBadge', title: 'awsInfoTitle', desc: 'awsInfoDesc', meta: 'awsInfoMeta' });
  bindInspector('data-k8s', K8S_DETAILS, { badge: 'k8sInfoBadge', title: 'k8sInfoTitle', desc: 'k8sInfoDesc', meta: 'k8sInfoMeta' });

  /* -------------------------------------------------------------
     6c. Scroll Animations (GSAP 3.12.5 + ScrollTrigger) & Card Hover
  ------------------------------------------------------------- */
  function initScrollAnimations() {
    if (prefersReducedMotion) return;
    if (typeof window.gsap === 'undefined' || typeof window.ScrollTrigger === 'undefined') return;

    const { gsap, ScrollTrigger } = window;
    gsap.registerPlugin(ScrollTrigger);

    const isMobileViewport = window.innerWidth < 768;

    function animateBatch(selector, vars = {}) {
      const els = gsap.utils.toArray(selector);
      if (!els.length) return;
      gsap.from(els, {
        y: vars.y ?? 22,
        opacity: 0,
        duration: vars.duration ?? 0.55,
        stagger: vars.stagger ?? 0.08,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: vars.trigger || els[0],
          start: 'top 86%',
          once: true,
        },
      });
    }

    // Everywhere Else: soft fade & slide-up with small stagger
    animateBatch('.pillar-grid .pillar-card', { stagger: 0.07 });
    animateBatch('#about .about-portrait-card, #about .about-card', { trigger: '#about .about-grid', stagger: 0.1 });
    animateBatch('.featured-duo', { trigger: '.featured-duo', duration: 0.6 });
    animateBatch('#infrastructure .arch-panel', { trigger: '#infrastructure .arch-panel', duration: 0.55 });
    animateBatch('#skillsGrid .skill-card', { trigger: '#skillsGrid', stagger: 0.07 });
    animateBatch('#certifications .card', { trigger: '#certifications', stagger: 0.1 });
    animateBatch('#contact .contact-row, #contact .contact-form', { trigger: '#contact .contact-grid', stagger: 0.08 });

    // Skill tags pop in sequentially
    const skillTags = gsap.utils.toArray('#skillsGrid .tag-row span');
    if (skillTags.length) {
      gsap.from(skillTags, {
        scale: 0.85,
        opacity: 0,
        duration: 0.4,
        stagger: isMobileViewport ? 0.015 : 0.025,
        ease: 'back.out(1.4)',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '#skillsGrid',
          start: 'top 85%',
          once: true,
        },
      });
    }

    // Metric numbers count up once and always end on exact original text
    const metricEls = gsap.utils.toArray('#about .metrics-inline strong');
    if (metricEls.length) {
      metricEls.forEach((el) => {
        const originalText = el.textContent.trim();
        const match = originalText.match(/^(\d+)(.*)$/);
        if (!match) return;
        const targetNum = parseInt(match[1], 10);
        const suffix = match[2] || '';
        const counter = { val: 0 };
        gsap.to(counter, {
          val: targetNum,
          duration: 0.75,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: '#about .metrics-inline',
            start: 'top 90%',
            once: true,
          },
          onUpdate: () => {
            el.textContent = `${Math.round(counter.val)}${suffix}`;
          },
          onComplete: () => {
            el.textContent = originalText;
          },
        });
      });
    }

    // Big Moment 1: Projects sticky stacking deck (>= 768px + fits within viewport)
    const projectsGrid = document.querySelector('.projects-grid');
    const projectCards = gsap.utils.toArray('.projects-grid .project-card');
    if (projectsGrid && projectCards.length) {
      let useDeck = !isMobileViewport;
      if (useDeck) {
        projectsGrid.classList.add('is-deck');
        const availableH = window.innerHeight - 130;
        const maxCardH = Math.max(...projectCards.map((c) => c.offsetHeight));
        if (maxCardH > availableH) {
          useDeck = false;
          projectsGrid.classList.remove('is-deck');
        }
      }

      if (useDeck) {
        projectCards.forEach((card, idx) => {
          const nextCard = projectCards[idx + 1];
          if (!nextCard) return;
          gsap.to(card, {
            scale: 0.94,
            opacity: 0.58,
            ease: 'none',
            scrollTrigger: {
              trigger: nextCard,
              start: 'top 80%',
              end: 'top 140px',
              scrub: true,
            },
          });
        });
      } else {
        gsap.from(projectCards, {
          y: 24,
          opacity: 0,
          duration: 0.55,
          stagger: 0.1,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: projectsGrid,
            start: 'top 86%',
            once: true,
          },
        });
      }
    }

    // Big Moment 2: Experience timeline line draw + alternating 3D card swing
    const timeline = document.querySelector('#experience .timeline');
    const timelineLine = timeline?.querySelector('.timeline-line');
    const expItems = gsap.utils.toArray('#experience .exp-item');
    if (timeline && timelineLine) {
      timeline.classList.add('has-gsap');
      gsap.from(timelineLine, {
        scaleY: 0,
        duration: 0.75,
        ease: 'power2.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: timeline,
          start: 'top 82%',
          once: true,
        },
      });
    }
    if (expItems.length) {
      expItems.forEach((item, idx) => {
        if (isMobileViewport) {
          gsap.from(item, {
            y: 20,
            opacity: 0,
            duration: 0.5,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: item,
              start: 'top 86%',
              once: true,
            },
          });
        } else {
          const fromLeft = idx % 2 === 0;
          gsap.from(item, {
            x: fromLeft ? -36 : 36,
            rotationY: fromLeft ? -6 : 6,
            opacity: 0,
            duration: 0.65,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: item,
              start: 'top 85%',
              once: true,
            },
          });
        }
      });
    }

    // Big Moment 3: Section heading word-by-word mask reveals (desktop), simple fade-up (mobile)
    const sectionHeadings = gsap.utils.toArray('main section h2');
    sectionHeadings.forEach((heading) => {
      if (isMobileViewport) {
        gsap.from(heading, {
          y: 16,
          opacity: 0,
          duration: 0.45,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: heading,
            start: 'top 88%',
            once: true,
          },
        });
        return;
      }

      const fullText = heading.textContent.replace(/\s+/g, ' ').trim();
      if (!fullText) return;
      heading.setAttribute('aria-label', fullText);

      const frag = document.createDocumentFragment();
      const wrapWord = (word) => {
        const mask = document.createElement('span');
        mask.className = 'word-mask';
        mask.setAttribute('aria-hidden', 'true');
        const inner = document.createElement('span');
        inner.className = 'word-inner';
        inner.textContent = word;
        mask.appendChild(inner);
        return mask;
      };

      Array.from(heading.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          node.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(part));
            } else {
              frag.appendChild(wrapWord(part));
            }
          });
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          const clone = node.cloneNode(false);
          clone.setAttribute('aria-hidden', 'true');
          node.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              clone.appendChild(document.createTextNode(part));
            } else {
              clone.appendChild(wrapWord(part));
            }
          });
          frag.appendChild(clone);
        }
      });

      heading.textContent = '';
      heading.appendChild(frag);

      const wordInners = heading.querySelectorAll('.word-inner');
      if (wordInners.length) {
        gsap.from(wordInners, {
          yPercent: 110,
          opacity: 0,
          duration: 0.55,
          stagger: 0.055,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: heading,
            start: 'top 88%',
            once: true,
          },
        });
      }
    });

    ScrollTrigger.refresh();
  }

  initScrollAnimations();

  if (!prefersReducedMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('.tilt-card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const rect = card.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        card.classList.add('is-tilting');
        card.style.setProperty('--lx', `${(e.clientX - rect.left).toFixed(1)}px`);
        card.style.setProperty('--ly', `${(e.clientY - rect.top).toFixed(1)}px`);
        // Crisp integer pixel parallax + directional 3D shadow (zero rotateX/rotateY text blur!)
        const px = Math.round(nx * 6);
        const py = Math.round(ny * 6 - 3);
        const sx = Math.round(-nx * 18);
        const sy = Math.round(-ny * 14 + 14);
        card.style.setProperty('--px', `${px}px`);
        card.style.setProperty('--py', `${py}px`);
        card.style.setProperty('--dx', `${sx}px`);
        card.style.setProperty('--dy', `${sy}px`);
        if (!card.closest('.projects-grid.is-deck')) {
          card.style.transform = 'translate3d(0, -4px, 0)';
        }
        card.style.boxShadow = `${sx}px ${sy}px 32px rgba(0, 0, 0, 0.24), 0 0 0 1px rgba(215, 172, 97, 0.42)`;
      });
      card.addEventListener('pointerleave', () => {
        card.classList.remove('is-tilting');
        if (!card.closest('.projects-grid.is-deck')) {
          card.style.transform = '';
        }
        card.style.boxShadow = '';
      });
    });
  }

  /* -------------------------------------------------------------
     7. Contact Copy & Form Handler
  ------------------------------------------------------------- */
  document.querySelectorAll('.copy-btn[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const value = btn.getAttribute('data-copy') || '';
      const original = btn.textContent;
      try {
        await navigator.clipboard.writeText(value);
        btn.textContent = 'Copied ✓';
      } catch {
        btn.textContent = value;
      }
      setTimeout(() => { btn.textContent = original; }, 1800);
    });
  });

  const contactForm = document.getElementById('contactForm');
  const formNote = document.getElementById('formNote');
  if (contactForm) {
    contactForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = (document.getElementById('cfName')?.value || '').trim();
      const email = (document.getElementById('cfEmail')?.value || '').trim();
      const msg = (document.getElementById('cfMessage')?.value || '').trim();
      const subject = encodeURIComponent(`DevOps Portfolio Inquiry from ${name}`);
      const body = encodeURIComponent(`From: ${name} (${email})\n\n${msg}`);
      if (formNote) formNote.textContent = 'Opening your default email client...';
      window.location.href = `mailto:shubhamthakur0580@gmail.com?subject=${subject}&body=${body}`;
    });
  }

  /* -------------------------------------------------------------
     8. Flowing Gold & Silver Particle Wave Backdrop (#waveCanvas)
  ------------------------------------------------------------- */
  function initWaveBackdrop() {
    const canvas = document.getElementById('waveCanvas');
    const aboutSection = document.getElementById('about');
    if (!canvas || !aboutSection) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    let visible = true;
    let rafId = 0;
    let t = 0;
    let isLight = htmlEl.getAttribute('data-theme') === 'light';

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = aboutSection.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawFrame() {
      const w = aboutSection.clientWidth;
      const h = aboutSection.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const cols = Math.min(54, Math.max(26, Math.floor(w / 24)));
      const rows = 11;
      for (let r = 0; r < rows; r++) {
        const rowRatio = r / (rows - 1);
        const yBase = h * (0.58 + rowRatio * 0.36);
        for (let c = 0; c < cols; c++) {
          const xRatio = c / (cols - 1);
          const x = xRatio * w;
          const wave =
            Math.sin(xRatio * 4.4 + t * 0.9 + r * 0.38) * (16 + r * 1.4) +
            Math.cos(xRatio * 7.2 - t * 0.65 + r * 0.22) * 8;
          const y = yBase + wave;
          const isGoldDot = (c + r) % 3 !== 0;
          const alpha = (isLight ? 0.22 : 0.42) * (0.35 + rowRatio * 0.65);
          ctx.fillStyle = isGoldDot
            ? `rgba(215, 172, 97, ${alpha})`
            : `rgba(192, 192, 192, ${alpha * 0.72})`;
          const rad = isGoldDot ? 1.55 : 1.2;
          ctx.beginPath();
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function tick() {
      rafId = 0;
      if (!visible || document.hidden || prefersReducedMotion) return;
      t += 0.022;
      drawFrame();
      rafId = requestAnimationFrame(tick);
    }

    resize();
    drawFrame();
    if (!prefersReducedMotion) tick();

    window.addEventListener('resize', () => {
      resize();
      drawFrame();
    });

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver((entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible && !rafId && !prefersReducedMotion) tick();
      });
      obs.observe(aboutSection);
    }

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && visible && !rafId && !prefersReducedMotion) tick();
    });

    return {
      setTheme(nextTheme) {
        isLight = nextTheme === 'light';
        drawFrame();
      },
    };
  }

  waveApi = initWaveBackdrop();

  /* -------------------------------------------------------------
     9. Elevated 3D Isometric Cloud Platform + Fallback Controller
  ------------------------------------------------------------- */
  function initHeroPlatform() {
    const stageWrap = document.getElementById('hero3dStage');
    const mount = document.getElementById('hero3dCanvasMount');
    const labelsHost = document.getElementById('hero3dLabels');
    const tooltip = document.getElementById('hero3dTooltip');
    const svgFallback = document.getElementById('k8sSvgFallback');
    const deployBtn = document.getElementById('deployBtn');
    const simBtn = document.getElementById('simulateIncidentBtn');
    const approveBtn = document.getElementById('approveFixBtn');
    const skipIntroBtn = document.getElementById('skipIntroBtn');
    const healthBadge = document.getElementById('hudHealthBadge');
    const statusText = document.getElementById('simStatusText');
    const modeLabel = document.getElementById('hero3dModeLabel');
    const simStepEls = Array.from(document.querySelectorAll('#simSteps li[data-step]'));

    if (!stageWrap || !mount) return null;

    const svgTargetPod = document.getElementById('svgTargetPod');
    const svgTargetPodText = document.getElementById('svgTargetPodText');
    const svgCanaryPod = document.getElementById('svgCanaryPod');
    const svgDeployPacket = document.getElementById('svgDeployPacket');

    const state = {
      mode: '3d', // '3d' | 'svg'
      isLight: htmlEl.getAttribute('data-theme') === 'light',
      inViewport: true,
      introDone: false,
      deploying: false,
      deployProgress: 0,
      autoDeployed: false,
      incidentPhase: 'idle', // 'idle' | 'alert' | 'diagnostics' | 'rca' | 'approval' | 'recovered'
      timers: [],
    };

    function clearTimers() {
      state.timers.forEach((id) => clearTimeout(id));
      state.timers = [];
    }

    function setSteps(activeStep, isAlert = false, allDone = false) {
      const order = ['alert', 'diagnostics', 'rca', 'approval', 'recovered'];
      const activeIdx = order.indexOf(activeStep);
      simStepEls.forEach((li) => {
        const idx = order.indexOf(li.getAttribute('data-step'));
        li.className = '';
        if (allDone) {
          li.classList.add('is-done');
        } else if (idx === activeIdx) {
          li.classList.add(isAlert ? 'is-alert' : 'is-active');
        } else if (activeIdx > -1 && idx < activeIdx) {
          li.classList.add('is-done');
        }
      });
    }

    function setHealth(ok, text) {
      if (healthBadge) {
        healthBadge.textContent = ok ? 'Healthy' : 'Incident Alert';
        healthBadge.className = `health-tag ${ok ? 'is-ok' : 'is-alert'}`;
      }
      if (statusText) statusText.textContent = text;
    }

    function syncSvgState() {
      if (svgTargetPod && svgTargetPodText) {
        const alerted = state.incidentPhase !== 'idle' && state.incidentPhase !== 'recovered';
        svgTargetPod.classList.toggle('is-alert', alerted);
        svgTargetPodText.textContent = alerted ? 'ERR' : 'OK';
      }
      if (svgCanaryPod) {
        svgCanaryPod.setAttribute('opacity', state.deploying || state.autoDeployed ? '1' : '0.45');
      }
    }

    function startDeploy(isAuto = false) {
      if (state.incidentPhase !== 'idle' && state.incidentPhase !== 'recovered') return;
      state.deploying = true;
      state.deployProgress = 0;
      setSteps(null, false, false);
      setHealth(true, isAuto ? 'Demo: Auto-deploying sample commit...' : 'Demo: Deploying commit -> Cluster -> Monitor');

      if (state.mode === 'svg' && svgDeployPacket) {
        const xs = [60, 160, 277, 388];
        let step = 0;
        svgDeployPacket.setAttribute('opacity', '1');
        const iv = setInterval(() => {
          svgDeployPacket.setAttribute('cx', String(xs[step]));
          step += 1;
          if (step >= xs.length) {
            clearInterval(iv);
            setTimeout(() => {
              svgDeployPacket.setAttribute('opacity', '0');
              state.deploying = false;
              syncSvgState();
              setHealth(true, 'Demo: Deploy complete · All pods Healthy');
            }, 350);
          }
        }, 380);
      }
    }

    function startIncident() {
      clearTimers();
      state.deploying = false;
      state.incidentPhase = 'alert';
      if (approveBtn) approveBtn.hidden = true;
      if (simBtn) simBtn.disabled = true;
      setHealth(false, 'Demo Incident: pod-api CrashLoopBackOff');
      setSteps('alert', true, false);
      syncSvgState();

      state.timers.push(
        setTimeout(() => {
          state.incidentPhase = 'diagnostics';
          setHealth(false, 'Demo Incident: DuoOps collecting pod & metrics diagnostics');
          setSteps('diagnostics', false, false);
        }, 900)
      );
      state.timers.push(
        setTimeout(() => {
          state.incidentPhase = 'rca';
          setHealth(false, 'Demo Incident: RCA matched OOMKill in container spec');
          setSteps('rca', false, false);
        }, 1900)
      );
      state.timers.push(
        setTimeout(() => {
          state.incidentPhase = 'approval';
          setHealth(false, 'Paused: Human approval required to apply fix');
          setSteps('approval', false, false);
          if (approveBtn) approveBtn.hidden = false;
        }, 2900)
      );
    }

    function approveFix() {
      if (state.incidentPhase !== 'approval') return;
      clearTimers();
      state.incidentPhase = 'recovered';
      if (approveBtn) approveBtn.hidden = true;
      if (simBtn) simBtn.disabled = false;
      setHealth(true, 'Demo Recovered: Rollout healthy after human approval');
      setSteps('recovered', false, true);
      syncSvgState();
      state.timers.push(
        setTimeout(() => {
          state.incidentPhase = 'idle';
        }, 2400)
      );
    }

    if (deployBtn) deployBtn.addEventListener('click', () => startDeploy(false));
    if (simBtn) simBtn.addEventListener('click', startIncident);
    if (approveBtn) approveBtn.addEventListener('click', approveFix);

    function activateSvgFallback(reason) {
      state.mode = 'svg';
      if (svgFallback) svgFallback.hidden = false;
      if (mount) mount.hidden = true;
      if (labelsHost) labelsHost.hidden = true;
      if (skipIntroBtn) skipIntroBtn.hidden = true;
      if (modeLabel) modeLabel.textContent = reason;
      setHealth(true, 'Demo: Interactive SVG pipeline Ready');
      setTimeout(() => startDeploy(true), 450);
    }

    // Decide whether to use static SVG fallback
    const testWebgl = () => {
      try {
        const c = document.createElement('canvas');
        return Boolean(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
      } catch {
        return false;
      }
    };

    const lowPower =
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) ||
      (navigator.deviceMemory && navigator.deviceMemory <= 2);

    if (prefersReducedMotion || lowPower || !testWebgl()) {
      activateSvgFallback(prefersReducedMotion ? 'SVG (Reduced Motion)' : 'SVG Mode');
      return {
        setTheme(nextTheme) { state.isLight = nextTheme === 'light'; },
      };
    }

    // Lazy-load Three.js Scene
    let sceneContext = null;

    async function bootThreeScene() {
      try {
        const THREE = await import('three');
        const { EffectComposer } = await import('three/addons/postprocessing/EffectComposer.js');
        const { RenderPass } = await import('three/addons/postprocessing/RenderPass.js');
        const { UnrealBloomPass } = await import('three/addons/postprocessing/UnrealBloomPass.js');
        const { OutputPass } = await import('three/addons/postprocessing/OutputPass.js');

        const isMobile = window.innerWidth < 768;
        if (modeLabel) modeLabel.textContent = isMobile ? 'Three.js 3D (Lite)' : 'Three.js 3D';

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(state.isLight ? 0xece9e2 : 0x080808, 0.036);

        const width = mount.clientWidth || 560;
        const height = mount.clientHeight || 332;
        const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 80);

        const introStartPos = new THREE.Vector3(0, 8.2, 16.5);
        const restPos = isMobile ? new THREE.Vector3(0, 4.9, 13.6) : new THREE.Vector3(0, 4.5, 11.8);
        const zoomIncidentPos = new THREE.Vector3(0.95, 3.8, 9.2);
        camera.position.copy(introStartPos);
        const lookAtTarget = new THREE.Vector3(0, 0.45, 0);
        camera.lookAt(lookAtTarget);

        let renderer = null;
        let composer = null;
        let bloomPass = null;
        let useBloom = !isMobile && !state.isLight;
        let isContextMounted = false;

        function mountRenderer() {
          if (isContextMounted) return;
          const w = mount.clientWidth || 560;
          const h = mount.clientHeight || 332;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
          renderer.setSize(w, h);
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          renderer.toneMappingExposure = 1.1;
          mount.innerHTML = '';
          mount.appendChild(renderer.domElement);

          composer = new EffectComposer(renderer);
          composer.addPass(new RenderPass(scene, camera));
          bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.14, 0.35, 0.86);
          composer.addPass(bloomPass);
          composer.addPass(new OutputPass());
          isContextMounted = true;
          state.inViewport = true;
          lastTime = performance.now();
          if (!rafId) rafId = requestAnimationFrame(animate);
        }

        function unmountRenderer() {
          if (!isContextMounted) return;
          state.inViewport = false;
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          try {
            composer?.dispose();
            renderer?.dispose();
            renderer?.forceContextLoss();
          } catch { }
          if (renderer?.domElement?.parentNode === mount) {
            mount.removeChild(renderer.domElement);
          }
          renderer = null;
          composer = null;
          bloomPass = null;
          isContextMounted = false;
        }

        // Balanced Studio Lighting (controlled center shine)
        const ambientLight = new THREE.AmbientLight(0xffffff, 1.1);
        const keyLight = new THREE.DirectionalLight(0xfff4dd, 1.6);
        keyLight.position.set(5, 10, 7);
        const rimLight = new THREE.DirectionalLight(0xd7ac61, 0.95);
        rimLight.position.set(-6, 5, -5);
        const clusterLight = new THREE.PointLight(0xd7ac61, 1.8, 12);
        clusterLight.position.set(1.1, 2.2, 0.5);
        const silverFill = new THREE.PointLight(0xe2e8f0, 1.5, 16);
        silverFill.position.set(-3.5, 2.6, 3.2);
        scene.add(ambientLight, keyLight, rimLight, clusterLight, silverFill);

        // Helper: Rounded Rectangle Extruded/Canvas Badge Textures
        function drawStationTexture(kind) {
          const canvas = document.createElement('canvas');
          canvas.width = 256;
          canvas.height = 256;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#121218';
          ctx.fillRect(0, 0, 256, 256);

          // Inner silver hairline border
          ctx.strokeStyle = 'rgba(229, 231, 235, 0.28)';
          ctx.lineWidth = 6;
          ctx.strokeRect(14, 14, 228, 228);

          ctx.save();
          ctx.translate(128, 128);

          if (kind === 'github') {
            // Crisp Brushed Silver GitHub Octocat emblem
            ctx.fillStyle = '#E5E7EB';
            ctx.beginPath();
            ctx.arc(0, 6, 54, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(-40, -24);
            ctx.lineTo(-46, -54);
            ctx.lineTo(-15, -38);
            ctx.moveTo(40, -24);
            ctx.lineTo(46, -54);
            ctx.lineTo(15, -38);
            ctx.fill();
            ctx.fillStyle = '#1A1A1A';
            ctx.beginPath();
            ctx.ellipse(0, 6, 34, 24, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#E5E7EB';
            ctx.beginPath();
            ctx.arc(-13, 4, 5.5, 0, Math.PI * 2);
            ctx.arc(13, 4, 5.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (kind === 'cicd') {
            // Dual-tone Gold & Silver CI/CD Infinity emblem
            ctx.lineWidth = 13;
            ctx.lineCap = 'round';
            ctx.strokeStyle = '#C0C0C0';
            ctx.beginPath();
            ctx.bezierCurveTo(-4, -40, -64, -40, -64, 0);
            ctx.bezierCurveTo(-64, 40, -4, 40, 0, 0);
            ctx.stroke();
            ctx.strokeStyle = '#D7AC61';
            ctx.beginPath();
            ctx.bezierCurveTo(4, -40, 64, -40, 64, 0);
            ctx.bezierCurveTo(64, 40, 4, 40, 0, 0);
            ctx.stroke();
          } else if (kind === 'monitoring') {
            // Crisp Emerald + Gold Grafana/Metrics swirl
            ctx.strokeStyle = '#34D399';
            ctx.lineWidth = 11;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(0, 0, 48, 0.3, Math.PI * 1.85);
            ctx.stroke();
            ctx.strokeStyle = '#D7AC61';
            ctx.beginPath();
            ctx.arc(4, 2, 26, 0.8, Math.PI * 2.1);
            ctx.stroke();
            ctx.fillStyle = '#34D399';
            ctx.beginPath();
            ctx.arc(0, 0, 8, 0, Math.PI * 2);
            ctx.fill();
          } else if (kind === 'k8s') {
            // Blue Kubernetes helm wheel
            ctx.fillStyle = '#326CE5';
            ctx.beginPath();
            for (let i = 0; i < 7; i++) {
              const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
              const px = Math.cos(a) * 86;
              const py = Math.sin(a) * 86;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 10;
            ctx.beginPath();
            ctx.arc(0, 0, 42, 0, Math.PI * 2);
            ctx.stroke();
            for (let i = 0; i < 7; i++) {
              const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * 16, Math.sin(a) * 16);
              ctx.lineTo(Math.cos(a) * 62, Math.sin(a) * 62);
              ctx.stroke();
            }
          }
          ctx.restore();
          const tex = new THREE.CanvasTexture(canvas);
          tex.colorSpace = THREE.SRGBColorSpace;
          return tex;
        }

        const worldGroup = new THREE.Group();
        scene.add(worldGroup);

        // Elevated Obsidian Platform Base & Double Gold Rim
        const baseGeo = new THREE.BoxGeometry(10.8, 0.36, 4.8);
        const baseMat = new THREE.MeshStandardMaterial({
          color: 0x1b1e2a,
          metalness: 0.64,
          roughness: 0.24,
        });
        const baseMesh = new THREE.Mesh(baseGeo, baseMat);
        baseMesh.position.y = -0.3;
        worldGroup.add(baseMesh);

        const rimGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(10.86, 0.38, 4.86));
        const rimMat = new THREE.LineBasicMaterial({ color: 0xd7ac61, transparent: true, opacity: 0.92 });
        const rimMesh = new THREE.LineSegments(rimGeo, rimMat);
        rimMesh.position.y = -0.3;
        worldGroup.add(rimMesh);

        // Warm Gold Radial Floor Aura under Kubernetes Pedestal
        const auraCanvas = document.createElement('canvas');
        auraCanvas.width = 256;
        auraCanvas.height = 256;
        const aCtx = auraCanvas.getContext('2d');
        const grad = aCtx.createRadialGradient(128, 128, 8, 128, 128, 124);
        grad.addColorStop(0, 'rgba(215, 172, 97, 0.22)');
        grad.addColorStop(0.55, 'rgba(215, 172, 97, 0.07)');
        grad.addColorStop(1, 'rgba(215, 172, 97, 0)');
        aCtx.fillStyle = grad;
        aCtx.fillRect(0, 0, 256, 256);
        const auraMesh = new THREE.Mesh(
          new THREE.CircleGeometry(2.6, 48),
          new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(auraCanvas), transparent: true, depthWrite: false })
        );
        auraMesh.rotation.x = -Math.PI / 2;
        auraMesh.position.set(1.1, -0.1, 0.1);
        worldGroup.add(auraMesh);

        // Soft Glowing Floor Grid under Platform
        const gridHelper = new THREE.GridHelper(18, 22, 0xd7ac61, 0x33384a);
        gridHelper.position.y = -0.52;
        gridHelper.material.transparent = true;
        gridHelper.material.opacity = 0.42;
        scene.add(gridHelper);

        // Raycast registry
        const interactiveMeshes = [];
        function tagMesh(mesh, toolText) {
          mesh.userData.toolName = toolText;
          interactiveMeshes.push(mesh);
        }

        // Station Builder
        function createSlabStation(x, z, kind, labelText) {
          const group = new THREE.Group();
          group.position.set(x, 0.56, z);

          const slabGeo = new THREE.BoxGeometry(1.38, 1.38, 0.42);
          const sideMat = new THREE.MeshStandardMaterial({ color: 0x191923, metalness: 0.55, roughness: 0.35 });
          const faceMat = new THREE.MeshStandardMaterial({
            map: drawStationTexture(kind),
            emissive: 0x111111,
            roughness: 0.25,
          });
          const slab = new THREE.Mesh(slabGeo, [sideMat, sideMat, sideMat, sideMat, faceMat, sideMat]);
          slab.add(
            new THREE.LineSegments(
              new THREE.EdgesGeometry(slabGeo),
              new THREE.LineBasicMaterial({ color: 0xc0c0c0, transparent: true, opacity: 0.45 })
            )
          );
          tagMesh(slab, labelText);
          group.add(slab);

          const padGeo = new THREE.BoxGeometry(1.62, 0.1, 1.25);
          const padMat = new THREE.MeshStandardMaterial({ color: 0x202432, metalness: 0.6, roughness: 0.3 });
          const pad = new THREE.Mesh(padGeo, padMat);
          pad.add(
            new THREE.LineSegments(
              new THREE.EdgesGeometry(padGeo),
              new THREE.LineBasicMaterial({ color: 0xd7ac61, transparent: true, opacity: 0.5 })
            )
          );
          pad.position.y = -0.7;
          group.add(pad);

          worldGroup.add(group);
          return group;
        }

        createSlabStation(-4.0, 0.2, 'github', 'GitHub — Source Repo & Webhooks');
        createSlabStation(-1.75, -0.25, 'cicd', 'CI/CD — Jenkins & GitHub Actions');
        const monitorGroup = createSlabStation(4.0, 0.2, 'monitoring', 'Monitoring — Prometheus, Grafana & Loki');

        // Kubernetes Circular Gold Pedestal + 3 Lit Pod Towers + Floating Blue Helm Badge
        const k8sGroup = new THREE.Group();
        k8sGroup.position.set(1.1, 0.02, 0.1);
        worldGroup.add(k8sGroup);

        const pedMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(1.72, 1.85, 0.2, 42),
          new THREE.MeshStandardMaterial({ color: 0x161621, metalness: 0.68, roughness: 0.28 })
        );
        tagMesh(pedMesh, 'Kubernetes Cluster — Worker Nodes & Services');
        k8sGroup.add(pedMesh);

        const goldRingMesh = new THREE.Mesh(
          new THREE.TorusGeometry(1.74, 0.04, 16, 64),
          new THREE.MeshStandardMaterial({
            color: 0xd7ac61,
            emissive: 0xd7ac61,
            emissiveIntensity: 0.65,
            roughness: 0.25,
          })
        );
        goldRingMesh.rotation.x = Math.PI / 2;
        goldRingMesh.position.y = 0.08;
        k8sGroup.add(goldRingMesh);

        // 3 Lit Server/Pod Towers with Rack LED Strips
        function createPodTower(px, pz, height, labelText, initialMatColor = 0xc0c0c0) {
          const podG = new THREE.Group();
          podG.position.set(px, height / 2 + 0.12, pz);
          const bodyMat = new THREE.MeshStandardMaterial({ color: 0x252c3d, metalness: 0.55, roughness: 0.28 });
          const bodyGeo = new THREE.BoxGeometry(0.56, height, 0.56);
          const body = new THREE.Mesh(bodyGeo, bodyMat);
          body.add(
            new THREE.LineSegments(
              new THREE.EdgesGeometry(bodyGeo),
              new THREE.LineBasicMaterial({ color: 0xc0c0c0, transparent: true, opacity: 0.42 })
            )
          );
          const capMat = new THREE.MeshStandardMaterial({
            color: initialMatColor,
            emissive: initialMatColor,
            emissiveIntensity: 0.95,
            roughness: 0.2,
          });
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.58), capMat);
          cap.position.y = height / 2 + 0.06;

          // Horizontal glowing front rack LED bars
          const ledMat = new THREE.MeshBasicMaterial({ color: initialMatColor });
          [-0.14, 0.06, 0.24].forEach((ly) => {
            const led = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.02), ledMat);
            led.position.set(0, ly, 0.285);
            podG.add(led);
          });

          tagMesh(body, labelText);
          tagMesh(cap, labelText);
          podG.add(body, cap);
          k8sGroup.add(podG);
          return { group: podG, bodyMat, capMat, baseHeight: height };
        }

        const podAuth = createPodTower(-0.78, 0.35, 0.92, 'Pod: auth-service (Healthy)', 0x60a5fa);
        const podApi = createPodTower(0.0, -0.35, 1.12, 'Pod: api-gateway (Healthy)', 0x60a5fa);
        const podCanary = createPodTower(0.82, 0.32, 0.9, 'Pod: v2-canary (Deploy Target)', 0xd7ac61);
        podCanary.group.scale.y = 0.4;

        // Floating Blue Kubernetes Helm Emblem
        const k8sBadgeMat = new THREE.MeshBasicMaterial({ map: drawStationTexture('k8s') });
        const k8sBadge = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.88, 0.12), k8sBadgeMat);
        k8sBadge.position.set(0, 1.95, 0);
        tagMesh(k8sBadge, 'Kubernetes Control Plane');
        k8sGroup.add(k8sBadge);

        // DuoOps AI-SRE Drone (hidden until incident)
        const droneGroup = new THREE.Group();
        const droneBody = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.24, 0),
          new THREE.MeshStandardMaterial({ color: 0xd7ac61, emissive: 0xd7ac61, emissiveIntensity: 1.0 })
        );
        const droneHalo = new THREE.Mesh(
          new THREE.TorusGeometry(0.36, 0.025, 10, 32),
          new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xd7ac61, emissiveIntensity: 0.9 })
        );
        droneHalo.rotation.x = Math.PI / 2;
        droneGroup.add(droneBody, droneHalo);
        droneGroup.visible = false;
        k8sGroup.add(droneGroup);

        // Incident Shockwave Ring
        const shockRingMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0, side: THREE.DoubleSide });
        const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 32), shockRingMat);
        shockRing.rotation.x = -Math.PI / 2;
        shockRing.position.set(0.0, 0.13, -0.35);
        k8sGroup.add(shockRing);

        // Energy Conduit Curves & Moving Data Packets
        const pipelineCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-4.0, 0.45, 0.2),
          new THREE.Vector3(-1.75, 0.45, -0.25),
          new THREE.Vector3(1.1, 0.42, 0.1),
          new THREE.Vector3(4.0, 0.45, 0.2),
        ]);
        const tubeGeo = new THREE.TubeGeometry(pipelineCurve, 48, 0.032, 8, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0xd7ac61,
          emissive: 0xd7ac61,
          emissiveIntensity: 0.65,
          transparent: true,
          opacity: 0.72,
        });
        worldGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        const ambientPackets = [0.08, 0.42, 0.74].map((offset) => {
          const p = new THREE.Mesh(
            new THREE.SphereGeometry(0.085, 12, 12),
            new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xd7ac61, emissiveIntensity: 1.4 })
          );
          worldGroup.add(p);
          return { mesh: p, offset };
        });

        const deployPacket = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 16, 16),
          new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xd7ac61, emissiveIntensity: 1.7 })
        );
        deployPacket.visible = false;
        worldGroup.add(deployPacket);

        // Always-Visible Projected DOM Labels
        const labelSpecs = isMobile
          ? [
            { id: 'gh', text: 'GitHub', pos: new THREE.Vector3(-4.0, -0.58, 0.55) },
            { id: 'ci', text: 'CI/CD', pos: new THREE.Vector3(-1.75, -0.58, 0.15) },
            { id: 'k8s', text: 'K8s Cluster', pos: new THREE.Vector3(1.1, -0.78, 1.0) },
            { id: 'mon', text: 'Monitoring', pos: new THREE.Vector3(4.0, -0.58, 0.55) },
          ]
          : [
            { id: 'gh', text: 'GitHub', pos: new THREE.Vector3(-4.0, -0.55, 0.55) },
            { id: 'ci', text: 'CI/CD', pos: new THREE.Vector3(-1.75, -0.55, 0.15) },
            { id: 'k8s', text: 'Kubernetes Cluster', pos: new THREE.Vector3(1.1, -0.7, 1.05) },
            { id: 'mon', text: 'Monitoring', pos: new THREE.Vector3(4.0, -0.55, 0.55) },
          ];

        const labelEls = labelSpecs.map((spec) => {
          const el = document.createElement('div');
          el.className = 'scene-label';
          el.textContent = spec.text;
          labelsHost.appendChild(el);
          return { ...spec, el };
        });

        function updateLabels() {
          if (!labelsHost) return;
          const w = mount.clientWidth || 560;
          const h = mount.clientHeight || 332;
          const tmp = new THREE.Vector3();
          labelEls.forEach((item) => {
            tmp.copy(item.pos).applyMatrix4(worldGroup.matrixWorld).project(camera);
            const rawX = (tmp.x * 0.5 + 0.5) * w;
            const rawY = (-tmp.y * 0.5 + 0.5) * h;
            const x = Math.min(w - 52, Math.max(52, rawX));
            const y = Math.min(h - 18, Math.max(22, rawY));
            item.el.style.left = `${x}px`;
            item.el.style.top = `${y}px`;
            item.el.classList.toggle(
              'is-alert',
              item.id === 'k8s' && state.incidentPhase !== 'idle' && state.incidentPhase !== 'recovered'
            );
            item.el.classList.toggle('is-deploy', state.deploying);
          });
        }

        // Mouse Parallax + Raycast Tooltip
        let targetRotY = -0.08;
        let targetRotX = 0.03;
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();

        mount.addEventListener('pointermove', (e) => {
          const rect = mount.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
          targetRotY = -0.08 + nx * 0.14;
          targetRotX = 0.03 - ny * 0.06;

          if (!isMobile && tooltip) {
            pointer.set(nx, ny);
            raycaster.setFromCamera(pointer, camera);
            const hits = raycaster.intersectObjects(interactiveMeshes, false);
            if (hits.length > 0 && hits[0].object.userData.toolName) {
              tooltip.textContent = hits[0].object.userData.toolName;
              tooltip.hidden = false;
            } else {
              tooltip.hidden = true;
            }
          }
        });

        mount.addEventListener('pointerleave', () => {
          targetRotY = -0.08;
          targetRotX = 0.03;
          if (tooltip) tooltip.hidden = true;
        });

        // Intro Fly-in & Skip Intro Button
        let introElapsed = 0;
        const introDuration = 1.5;

        function finishIntro() {
          if (state.introDone) return;
          state.introDone = true;
          if (skipIntroBtn) skipIntroBtn.hidden = true;
          camera.position.copy(restPos);
          if (!state.autoDeployed) {
            state.autoDeployed = true;
            startDeploy(true);
          }
        }

        if (skipIntroBtn) {
          skipIntroBtn.addEventListener('click', finishIntro);
        }

        // Animation Loop + FPS Bloom Auto-Guard
        let lastTime = performance.now();
        let fpsFrames = 0;
        let fpsAccum = 0;
        let rafId = 0;
        let waveT = 0;

        function resizeScene() {
          if (!renderer || !composer) return;
          const nw = mount.clientWidth || 560;
          const nh = mount.clientHeight || 332;
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
          composer.setSize(nw, nh);
        }
        window.addEventListener('resize', resizeScene);

        function animate(now) {
          rafId = 0;
          if (!isContextMounted || !state.inViewport || document.hidden || !renderer || !composer) return;
          const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
          lastTime = now;
          waveT += dt;

          // FPS Guard (auto-disable bloom if < 40 FPS)
          fpsFrames += 1;
          fpsAccum += dt;
          if (fpsAccum >= 1.2) {
            const fps = fpsFrames / fpsAccum;
            if (fps < 40) useBloom = false;
            fpsFrames = 0;
            fpsAccum = 0;
          }

          // Camera Intro / Incident Focus
          if (!state.introDone) {
            introElapsed += dt;
            const p = Math.min(1, introElapsed / introDuration);
            const eased = 1 - Math.pow(1 - p, 3);
            camera.position.lerpVectors(introStartPos, restPos, eased);
            if (p >= 1) finishIntro();
          } else {
            const focusIncident =
              state.incidentPhase !== 'idle' && state.incidentPhase !== 'recovered';
            const desiredPos = focusIncident ? zoomIncidentPos : restPos;
            camera.position.lerp(desiredPos, 0.08);
          }
          camera.lookAt(lookAtTarget);

          // Gentle float + parallax
          worldGroup.rotation.y += (targetRotY - worldGroup.rotation.y) * 0.07;
          worldGroup.rotation.x += (targetRotX - worldGroup.rotation.x) * 0.07;
          k8sBadge.position.y = 1.95 + Math.sin(waveT * 2.1) * 0.08;
          k8sBadge.rotation.y = Math.sin(waveT * 0.8) * 0.25;
          monitorGroup.rotation.y = Math.sin(waveT * 0.6) * 0.04;

          // Ambient data packets
          ambientPackets.forEach((pkt) => {
            const rawU = (waveT * 0.24 + pkt.offset) % 1;
            const u = Math.max(0.001, Math.min(0.999, rawU < 0 ? rawU + 1 : rawU));
            pkt.mesh.position.copy(pipelineCurve.getPointAt(u));
          });

          // Active Deploy Commit Packet + Canary Pod spin-up
          if (state.deploying) {
            state.deployProgress = Math.min(1, state.deployProgress + dt * 0.42);
            deployPacket.visible = true;
            const deployU = Math.max(0.001, Math.min(0.999, state.deployProgress));
            deployPacket.position.copy(pipelineCurve.getPointAt(deployU));
            const canaryScale = state.deployProgress > 0.55
              ? Math.min(1, 0.4 + ((state.deployProgress - 0.55) / 0.35) * 0.6)
              : 0.4;
            podCanary.group.scale.y = canaryScale;
            if (state.deployProgress >= 1) {
              state.deploying = false;
              deployPacket.visible = false;
              setHealth(true, 'Demo: Deploy complete · All pods Healthy');
            }
          }

          // Incident Visuals & DuoOps Drone
          const inIncident = state.incidentPhase !== 'idle' && state.incidentPhase !== 'recovered';
          if (inIncident) {
            podApi.capMat.color.setHex(0xef4444);
            podApi.capMat.emissive.setHex(0xef4444);
            podApi.capMat.emissiveIntensity = 1.1 + Math.sin(waveT * 8) * 0.4;

            const pulse = (waveT * 1.4) % 1;
            shockRing.scale.setScalar(1 + pulse * 2.5);
            shockRingMat.opacity = (1 - pulse) * 0.7;

            droneGroup.visible = state.incidentPhase !== 'alert';
            droneGroup.position.set(
              Math.cos(waveT * 2.8) * 0.55,
              1.62 + Math.sin(waveT * 4) * 0.08,
              -0.35 + Math.sin(waveT * 2.8) * 0.55
            );
            droneGroup.rotation.y += dt * 3.2;
          } else {
            podApi.capMat.color.setHex(state.incidentPhase === 'recovered' ? 0x22c55e : 0x60a5fa);
            podApi.capMat.emissive.setHex(state.incidentPhase === 'recovered' ? 0x22c55e : 0x60a5fa);
            podApi.capMat.emissiveIntensity = 0.75;
            shockRingMat.opacity = 0;
            droneGroup.visible = false;
          }

          worldGroup.updateMatrixWorld();
          updateLabels();

          if (useBloom) composer.render();
          else renderer.render(scene, camera);

          rafId = requestAnimationFrame(animate);
        }

        webglManager.register('hero', stageWrap, {
          activate: () => mountRenderer(),
          deactivate: () => unmountRenderer(),
          enabled: true,
        });

        sceneContext = {
          setTheme(nextTheme) {
            state.isLight = nextTheme === 'light';
            useBloom = !isMobile && !state.isLight;
            scene.fog.color.setHex(state.isLight ? 0xece9e2 : 0x080808);
            gridHelper.material.opacity = state.isLight ? 0.14 : 0.25;
          },
        };
      } catch {
        activateSvgFallback('SVG Fallback');
      }
    }

    bootThreeScene();

    return {
      setTheme(nextTheme) {
        state.isLight = nextTheme === 'light';
        if (sceneContext) sceneContext.setTheme(nextTheme);
      },
    };
  }

  sceneApi = initHeroPlatform();

  /* -------------------------------------------------------------
     10. AWS Multi-AZ 3D Architecture ("Trace a request")
  ------------------------------------------------------------- */
  function initAwsArchitecture3D() {
    const stageBox = document.getElementById('aws3dStage');
    const mount = document.getElementById('aws3dCanvasMount');
    const labelsHost = document.getElementById('aws3dLabels');
    const tooltip = document.getElementById('aws3dTooltip');
    const fallback2d = document.getElementById('aws2dFallback');
    const modeLabel = document.getElementById('aws3dModeLabel');
    const traceText = document.getElementById('awsTraceText');
    const healthBadge = document.getElementById('awsHealthBadge');
    const sendReqBtn = document.getElementById('awsSendReqBtn');
    const killApp1Btn = document.getElementById('awsKillApp1Btn');
    const resetDemoBtn = document.getElementById('awsResetDemoBtn');
    const layerPills = Array.from(document.querySelectorAll('[data-aws-layer]'));

    if (!stageBox || !mount) return null;

    const aws2dApp1 = document.getElementById('aws2dApp1');
    const aws2dApp1Status = document.getElementById('aws2dApp1Status');
    const aws2dApp2 = document.getElementById('aws2dApp2');
    const aws2dIgw = document.getElementById('aws2dIgw');
    const aws2dAlb = document.getElementById('aws2dAlb');
    const aws2dRdsPrimary = document.getElementById('aws2dRdsPrimary');

    const narrowMq = window.matchMedia('(max-width: 767px)');
    const lowPower =
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) ||
      (navigator.deviceMemory && navigator.deviceMemory <= 2);

    const testWebgl = () => {
      try {
        const c = document.createElement('canvas');
        return Boolean(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
      } catch {
        return false;
      }
    };

    const use2dFallback = prefersReducedMotion || narrowMq.matches || lowPower || !testWebgl();

    const state = {
      activeLayer: 'all', // 'all' | 'vpc' | 'public' | 'private'
      exploded: false,
      app1Health: 'healthy', // 'healthy' | 'failed' | 'launching'
      app1Replaced: false,
      routeTarget: 'app1', // 'app1' | 'app2'
      tracing: false,
      traceProgress: 0,
      traceHop: '',
      timers: [],
      isLight: htmlEl.getAttribute('data-theme') === 'light',
    };

    function clearTimers() {
      state.timers.forEach((id) => clearTimeout(id));
      state.timers = [];
    }

    function readCssHex(varName, fallback) {
      const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
      if (/^#[0-9a-fA-F]{6}$/.test(raw)) return parseInt(raw.slice(1), 16);
      return fallback;
    }

    function setTraceStatus(ok, text) {
      if (healthBadge) {
        healthBadge.textContent = ok ? 'Healthy (AZ-a + AZ-b)' : 'Failover Active (AZ-b)';
        healthBadge.className = `health-tag ${ok ? 'is-ok' : 'is-alert'}`;
      }
      if (traceText) traceText.textContent = text;
    }

    function sync2dState() {
      if (aws2dApp1 && aws2dApp1Status) {
        aws2dApp1.classList.toggle('is-failed', state.app1Health === 'failed');
        aws2dApp1Status.textContent =
          state.app1Health === 'failed'
            ? 'Health Check Failed'
            : state.app1Health === 'launching'
              ? 'ASG Launching...'
              : state.app1Replaced
                ? 'Healthy (ASG Replacement)'
                : 'Healthy';
      }
      [aws2dIgw, aws2dAlb, aws2dApp1, aws2dApp2, aws2dRdsPrimary].forEach((el) => el?.classList.remove('is-active-hop'));
      if (state.traceHop === 'igw') aws2dIgw?.classList.add('is-active-hop');
      if (state.traceHop === 'alb') aws2dAlb?.classList.add('is-active-hop');
      if (state.traceHop === 'ec2') (state.routeTarget === 'app1' ? aws2dApp1 : aws2dApp2)?.classList.add('is-active-hop');
      if (state.traceHop === 'rds') aws2dRdsPrimary?.classList.add('is-active-hop');
    }

    function setLayerMode(layer) {
      if (state.activeLayer === layer && layer !== 'all') {
        state.activeLayer = 'all';
        state.exploded = false;
      } else {
        state.activeLayer = layer;
        state.exploded = layer !== 'all';
      }
      layerPills.forEach((btn) => {
        btn.classList.toggle('is-active', btn.getAttribute('data-aws-layer') === state.activeLayer);
      });
    }

    layerPills.forEach((btn) => {
      btn.addEventListener('click', () => setLayerMode(btn.getAttribute('data-aws-layer') || 'all'));
    });

    function runSendRequest() {
      if (state.tracing) return;
      state.tracing = true;
      state.traceProgress = 0;
      state.routeTarget = state.app1Health === 'healthy' ? 'app1' : 'app2';
      const targetName = state.routeTarget === 'app1' ? 'EC2 App-1 (AZ-a)' : 'EC2 App-2 (AZ-b)';

      const hops = [
        { at: 0, hop: 'igw', msg: 'Hop 1/4 · Internet Gateway receives HTTPS request at VPC edge' },
        { at: 650, hop: 'alb', msg: `Hop 2/4 · ALB (spanning AZ-a & AZ-b) routes to healthy ${targetName}` },
        { at: 1350, hop: 'ec2', msg: `Hop 3/4 · ${targetName} processes request in Private Subnet` },
        { at: 2050, hop: 'rds', msg: 'Hop 4/4 · Amazon RDS Primary (AZ-a) executes query & syncs to AZ-b Standby' },
        { at: 2700, hop: '', msg: 'Demo: Request complete (200 OK) · NAT Gateway handles outbound-only traffic' },
      ];

      hops.forEach((h) => {
        state.timers.push(
          setTimeout(() => {
            state.traceHop = h.hop;
            setTraceStatus(state.app1Health === 'healthy', h.msg);
            sync2dState();
            if (!h.hop) state.tracing = false;
          }, h.at)
        );
      });
    }

    function runKillApp1() {
      clearTimers();
      state.tracing = false;
      state.traceHop = '';
      state.app1Health = 'failed';
      state.routeTarget = 'app2';
      if (killApp1Btn) killApp1Btn.disabled = true;
      if (resetDemoBtn) resetDemoBtn.hidden = false;

      // Step 1: Health check fails
      setTraceStatus(false, 'Step 1/5 · Health check failed on EC2 App-1 (AZ-a)');
      sync2dState();

      // Step 2: ALB stops sending traffic to App-1 -> routes to App-2
      state.timers.push(
        setTimeout(() => {
          setTraceStatus(false, 'Step 2/5 · ALB drained App-1 and shifted 100% traffic to EC2 App-2 (AZ-b)');
        }, 1100)
      );

      // Step 3: ASG launches replacement in AZ-a
      state.timers.push(
        setTimeout(() => {
          state.app1Health = 'launching';
          state.app1Replaced = true;
          setTraceStatus(false, 'Step 3/5 · Auto Scaling Group launching replacement EC2 instance in AZ-a...');
          sync2dState();
        }, 2300)
      );

      // Step 4: Replacement passes ALB health check
      state.timers.push(
        setTimeout(() => {
          state.app1Health = 'healthy';
          setTraceStatus(true, 'Step 4/5 · Replacement EC2 App-1 passed ALB health check in AZ-a');
          sync2dState();
        }, 3600)
      );

      // Step 5: Traffic returns cleanly across AZ-a + AZ-b
      state.timers.push(
        setTimeout(() => {
          state.routeTarget = 'app1';
          if (killApp1Btn) killApp1Btn.disabled = false;
          setTraceStatus(true, 'Step 5/5 · Traffic balanced across AZ-a & AZ-b (Demo Complete)');
        }, 4700)
      );
    }

    function resetDemo() {
      clearTimers();
      state.tracing = false;
      state.traceProgress = 0;
      state.traceHop = '';
      state.app1Health = 'healthy';
      state.app1Replaced = false;
      state.routeTarget = 'app1';
      if (killApp1Btn) killApp1Btn.disabled = false;
      if (resetDemoBtn) resetDemoBtn.hidden = true;
      setLayerMode('all');
      setTraceStatus(true, 'Demo: Click "Send Request" to trace IGW → ALB → EC2 → RDS');
      sync2dState();
    }

    sendReqBtn?.addEventListener('click', runSendRequest);
    killApp1Btn?.addEventListener('click', runKillApp1);
    resetDemoBtn?.addEventListener('click', resetDemo);

    if (use2dFallback) {
      stageBox.hidden = true;
      if (fallback2d) fallback2d.hidden = false;
      if (modeLabel) modeLabel.textContent = prefersReducedMotion ? '2D (Reduced Motion)' : '2D Multi-AZ';
      sync2dState();
      return { setTheme(nextTheme) { state.isLight = nextTheme === 'light'; } };
    }

    let sceneContext = null;

    async function bootAwsThree() {
      try {
        const THREE = await import('three');

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, (mount.clientWidth || 680) / 400, 0.1, 80);
        camera.position.set(0, 9.4, 10.6);
        const lookTarget = new THREE.Vector3(0, 0.05, -0.25);
        camera.lookAt(lookTarget);
        camera.updateMatrixWorld();

        const ambient = new THREE.AmbientLight(0xffffff, 0.95);
        const keyLight = new THREE.DirectionalLight(0xfff4dd, 1.45);
        keyLight.position.set(5, 11, 6);
        scene.add(ambient, keyLight);

        const worldGroup = new THREE.Group();
        worldGroup.rotation.y = -0.05;
        scene.add(worldGroup);

        const cpGroup = new THREE.Group();
        const netGroup = new THREE.Group();
        const workersGroup = new THREE.Group();
        worldGroup.add(cpGroup, netGroup, workersGroup);

        let activeK8sLayer = 'all';
        const k8sLayerPills = Array.from(document.querySelectorAll('[data-k8s-layer]'));
        const setK8sLayerMode = (layer) => {
          activeK8sLayer = activeK8sLayer === layer && layer !== 'all' ? 'all' : layer;
          k8sLayerPills.forEach((btn) => {
            btn.classList.toggle('is-active', btn.getAttribute('data-k8s-layer') === activeK8sLayer);
          });
        };
        k8sLayerPills.forEach((btn) => {
          btn.addEventListener('click', () => setK8sLayerMode(btn.getAttribute('data-k8s-layer') || 'all'));
        });

        const interactiveNodes = [];
        function registerNode(mesh, awsKey, labelText) {
          mesh.userData.awsKey = awsKey;
          mesh.userData.labelText = labelText;
          interactiveNodes.push(mesh);
        }

        const cGold = () => readCssHex('--gold', 0xd7ac61);
        const cCard = () => readCssHex('--card', 0x1a1a1a);
        const cBg = () => readCssHex('--bg', 0x080808);
        const cSilver = () => readCssHex('--silver', 0xc0c0c0);
        const cOk = () => readCssHex('--ok', 0x22c55e);
        const cDanger = () => readCssHex('--danger', 0xef4444);

        // Layer groups (explode independently on click)
        const vpcLayer = new THREE.Group();
        const publicLayer = new THREE.Group();
        const privateLayer = new THREE.Group();
        const edgeGroup = new THREE.Group();
        worldGroup.add(vpcLayer, publicLayer, privateLayer, edgeGroup);

        // Edge Outside VPC: IGW & S3
        const igwMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.45, 0.52, 0.9),
          new THREE.MeshStandardMaterial({ color: cCard(), metalness: 0.5, roughness: 0.3 })
        );
        igwMesh.position.set(-2.2, 0.26, -3.7);
        const igwTrim = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(1.47, 0.54, 0.92)),
          new THREE.LineBasicMaterial({ color: cGold() })
        );
        igwMesh.add(igwTrim);
        registerNode(igwMesh, 'igw', 'Internet Gateway (Outside VPC Edge)');
        edgeGroup.add(igwMesh);

        const s3Mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.55, 0.65, 24),
          new THREE.MeshStandardMaterial({ color: cCard(), metalness: 0.55, roughness: 0.3 })
        );
        s3Mesh.position.set(2.5, 0.32, -3.7);
        const s3Rim = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.56, 0.56, 0.66, 16)),
          new THREE.LineBasicMaterial({ color: cSilver() })
        );
        s3Mesh.add(s3Rim);
        registerNode(s3Mesh, 's3', 'Amazon S3 (Outside VPC)');
        edgeGroup.add(s3Mesh);

        // VPC Base Plate (10.0.0.0/16) with AZ-a (left) and AZ-b (right) dividers
        const vpcBase = new THREE.Mesh(
          new THREE.BoxGeometry(8.8, 0.24, 5.2),
          new THREE.MeshStandardMaterial({ color: cBg(), metalness: 0.65, roughness: 0.35 })
        );
        vpcBase.position.set(0, -0.18, 0.3);
        const vpcEdge = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(8.84, 0.26, 5.24)),
          new THREE.LineBasicMaterial({ color: cGold(), transparent: true, opacity: 0.75 })
        );
        vpcBase.add(vpcEdge);
        registerNode(vpcBase, 'vpc', 'Amazon VPC (10.0.0.0/16) · Click to explode');
        vpcLayer.add(vpcBase);

        // AZ-a & AZ-b zone plates on VPC base
        [-2.15, 2.15].forEach((ax, idx) => {
          const azPlate = new THREE.Mesh(
            new THREE.BoxGeometry(3.9, 0.06, 4.7),
            new THREE.MeshStandardMaterial({ color: cCard(), metalness: 0.4, roughness: 0.45 })
          );
          azPlate.position.set(ax, -0.02, 0.3);
          const azEdge = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(3.92, 0.07, 4.72)),
            new THREE.LineBasicMaterial({ color: cSilver(), transparent: true, opacity: 0.32 })
          );
          azPlate.add(azEdge);
          registerNode(azPlate, 'vpc', idx === 0 ? 'Availability Zone: AZ-a' : 'Availability Zone: AZ-b');
          vpcLayer.add(azPlate);
        });

        // Public Subnets (AZ-a & AZ-b) + Spanning ALB + NAT Gateway (AZ-a Outbound Only)
        [-2.15, 2.15].forEach((ax, idx) => {
          const pubPlate = new THREE.Mesh(
            new THREE.BoxGeometry(3.55, 0.14, 1.5),
            new THREE.MeshStandardMaterial({ color: 0x181c26, metalness: 0.45, roughness: 0.35 })
          );
          pubPlate.position.set(ax, 0.14, -1.25);
          registerNode(pubPlate, 'public-subnet', idx === 0 ? 'Public Subnet AZ-a (10.0.1.0/24)' : 'Public Subnet AZ-b (10.0.2.0/24)');
          publicLayer.add(pubPlate);
        });

        const albMesh = new THREE.Mesh(
          new THREE.BoxGeometry(5.1, 0.42, 0.72),
          new THREE.MeshStandardMaterial({ color: cCard(), metalness: 0.5, roughness: 0.25 })
        );
        albMesh.position.set(0.55, 0.44, -1.35);
        albMesh.add(
          new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(5.14, 0.44, 0.74)),
            new THREE.LineBasicMaterial({ color: cGold() })
          )
        );
        registerNode(albMesh, 'alb', 'Application Load Balancer (Spans AZ-a + AZ-b)');
        publicLayer.add(albMesh);

        const natMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 0.38, 0.62),
          new THREE.MeshStandardMaterial({ color: cCard(), metalness: 0.5, roughness: 0.35 })
        );
        natMesh.position.set(-3.35, 0.42, -1.35);
        natMesh.add(
          new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(1.18, 0.4, 0.64)),
            new THREE.LineBasicMaterial({ color: cSilver() })
          )
        );
        registerNode(natMesh, 'nat', 'NAT Gateway (AZ-a Outbound Egress Only)');
        publicLayer.add(natMesh);

        // Private Subnets (AZ-a & AZ-b) + ASG EC2 App-1 / App-2 + RDS Primary / Standby
        [-2.15, 2.15].forEach((ax, idx) => {
          const privPlate = new THREE.Mesh(
            new THREE.BoxGeometry(3.55, 0.14, 2.55),
            new THREE.MeshStandardMaterial({ color: 0x15151f, metalness: 0.45, roughness: 0.38 })
          );
          privPlate.position.set(ax, 0.14, 1.15);
          registerNode(privPlate, 'private-subnet', idx === 0 ? 'Private Subnet AZ-a (10.0.3.0/24)' : 'Private Subnet AZ-b (10.0.4.0/24)');
          privateLayer.add(privPlate);
        });

        function createEc2Cube(px, pz, labelText) {
          const mat = new THREE.MeshStandardMaterial({ color: cCard(), metalness: 0.45, roughness: 0.28 });
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.64, 0.78), mat);
          mesh.position.set(px, 0.54, pz);
          const capMat = new THREE.MeshStandardMaterial({ color: cOk(), emissive: cOk(), emissiveIntensity: 0.75 });
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.1, 0.79), capMat);
          cap.position.y = 0.34;
          mesh.add(cap);
          registerNode(mesh, 'ec2', labelText);
          privateLayer.add(mesh);
          return { mesh, mat, capMat };
        }

        const ec2App1 = createEc2Cube(-2.15, 0.72, 'EC2 App-1 (Private AZ-a)');
        const ec2App2 = createEc2Cube(2.15, 0.72, 'EC2 App-2 (Private AZ-b)');

        const rdsPrimary = new THREE.Mesh(
          new THREE.CylinderGeometry(0.54, 0.54, 0.65, 24),
          new THREE.MeshStandardMaterial({ color: cCard(), metalness: 0.55, roughness: 0.25 })
        );
        rdsPrimary.position.set(-2.15, 0.54, 2.25);
        rdsPrimary.add(
          new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.56, 0.56, 0.67, 16)),
            new THREE.LineBasicMaterial({ color: cGold() })
          )
        );
        registerNode(rdsPrimary, 'rds', 'Amazon RDS Primary (Private AZ-a)');
        privateLayer.add(rdsPrimary);

        const rdsStandby = new THREE.Mesh(
          new THREE.CylinderGeometry(0.54, 0.54, 0.65, 24),
          new THREE.MeshStandardMaterial({ color: cCard(), metalness: 0.55, roughness: 0.35 })
        );
        rdsStandby.position.set(2.15, 0.54, 2.25);
        rdsStandby.add(
          new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.56, 0.56, 0.67, 16)),
            new THREE.LineBasicMaterial({ color: cSilver() })
          )
        );
        registerNode(rdsStandby, 'rds', 'Amazon RDS Standby (Private AZ-b)');
        privateLayer.add(rdsStandby);

        // Inbound Path Curves (Gold): App-1 & App-2
        const inboundApp1Curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-2.2, 0.55, -3.7),  // IGW
          new THREE.Vector3(0.55, 0.72, -1.35), // ALB
          new THREE.Vector3(-2.15, 0.72, 0.72), // EC2 App-1
          new THREE.Vector3(-2.15, 0.72, 2.25), // RDS Primary
        ]);
        const inboundApp2Curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-2.2, 0.55, -3.7),  // IGW
          new THREE.Vector3(0.55, 0.72, -1.35), // ALB
          new THREE.Vector3(2.15, 0.72, 0.72),  // EC2 App-2
          new THREE.Vector3(-2.15, 0.72, 2.25), // RDS Primary
        ]);
        const inboundTube = new THREE.Mesh(
          new THREE.TubeGeometry(inboundApp1Curve, 40, 0.03, 8, false),
          new THREE.MeshBasicMaterial({ color: cGold(), transparent: true, opacity: 0.65 })
        );
        worldGroup.add(inboundTube);

        // Outbound Only Egress Curve (Silver Dashed): Private EC2 -> NAT GW -> IGW
        const outboundCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-2.45, 0.55, 0.72), // Private EC2
          new THREE.Vector3(-3.35, 0.62, -1.35), // NAT GW
          new THREE.Vector3(-2.2, 0.55, -3.7), // IGW
        ]);
        const outboundLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(outboundCurve.getPoints(36)),
          new THREE.LineDashedMaterial({ color: cSilver(), dashSize: 0.25, gapSize: 0.16, transparent: true, opacity: 0.85 })
        );
        outboundLine.computeLineDistances();
        worldGroup.add(outboundLine);

        // RDS Primary -> Standby Sync Line
        const rdsSyncLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-2.15, 0.54, 2.25),
            new THREE.Vector3(2.15, 0.54, 2.25),
          ]),
          new THREE.LineDashedMaterial({ color: cSilver(), dashSize: 0.2, gapSize: 0.15, transparent: true, opacity: 0.6 })
        );
        rdsSyncLine.computeLineDistances();
        worldGroup.add(rdsSyncLine);

        // Trace Request Glowing Packet + Outbound Ambient Packet
        const tracePacket = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 16, 16),
          new THREE.MeshBasicMaterial({ color: cGold() })
        );
        tracePacket.visible = false;
        worldGroup.add(tracePacket);

        const outboundPacket = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 12, 12),
          new THREE.MeshBasicMaterial({ color: cSilver() })
        );
        worldGroup.add(outboundPacket);

        // Projected DOM Labels (spaced across 4 rows for zero overlap)
        const labelSpecs = [
          { text: 'IGW', pos: new THREE.Vector3(-2.2, 0.8, -4.15) },
          { text: 'S3 (Outside VPC)', pos: new THREE.Vector3(2.5, 0.85, -4.15) },
          { text: 'ALB (AZ-a + AZ-b)', pos: new THREE.Vector3(0.95, 0.9, -1.55) },
          { text: 'NAT (Outbound)', pos: new THREE.Vector3(-3.35, 0.85, -1.55) },
          { text: 'App-1 (AZ-a)', pos: new THREE.Vector3(-2.15, 1.0, 0.45) },
          { text: 'App-2 (AZ-b)', pos: new THREE.Vector3(2.15, 1.0, 0.45) },
          { text: 'RDS Primary', pos: new THREE.Vector3(-2.15, 0.95, 2.55) },
          { text: 'RDS Standby', pos: new THREE.Vector3(2.15, 0.95, 2.55) },
        ];
        const labelEls = labelSpecs.map((spec) => {
          const el = document.createElement('div');
          el.className = 'scene-label';
          el.textContent = spec.text;
          labelsHost?.appendChild(el);
          return { ...spec, el };
        });

        function updateAwsLabels() {
          if (!labelsHost) return;
          const w = mount.clientWidth || 680;
          const h = mount.clientHeight || 360;
          const tmp = new THREE.Vector3();
          labelEls.forEach((item) => {
            tmp.copy(item.pos).applyMatrix4(worldGroup.matrixWorld).project(camera);
            const x = Math.min(w - 54, Math.max(54, (tmp.x * 0.5 + 0.5) * w));
            const y = Math.min(h - 18, Math.max(18, (-tmp.y * 0.5 + 0.5) * h));
            item.el.style.left = `${x}px`;
            item.el.style.top = `${y}px`;
            if (item.text.startsWith('App-1')) {
              item.el.classList.toggle('is-alert', state.app1Health === 'failed');
              item.el.textContent =
                state.app1Health === 'failed'
                  ? 'App-1 (Failed)'
                  : state.app1Health === 'launching'
                    ? 'App-1 (Launching)'
                    : state.app1Replaced
                      ? 'App-1b (AZ-a)'
                      : 'App-1 (AZ-a)';
            }
          });
        }

        // Drag to rotate + Click layer to explode + Hover inspector
        let rotY = -0.05;
        let rotX = 0.02;
        let dragging = false;
        let dragStartX = 0;
        let dragBaseY = -0.05;
        let dragMoved = false;
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();

        mount.style.cursor = 'grab';
        mount.addEventListener('pointerdown', (e) => {
          dragging = true;
          dragMoved = false;
          dragStartX = e.clientX;
          dragBaseY = rotY;
          mount.style.cursor = 'grabbing';
        });
        window.addEventListener('pointerup', () => {
          if (!dragging) return;
          dragging = false;
          mount.style.cursor = 'grab';
        });
        mount.addEventListener('pointermove', (e) => {
          const rect = mount.getBoundingClientRect();
          if (dragging) {
            const dx = e.clientX - dragStartX;
            if (Math.abs(dx) > 4) dragMoved = true;
            rotY = Math.max(-0.95, Math.min(0.85, dragBaseY + dx * 0.006));
            return;
          }
          if (tooltip) {
            pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -(((e.clientY - rect.top) / rect.height) * 2 - 1));
            raycaster.setFromCamera(pointer, camera);
            const hits = raycaster.intersectObjects(interactiveNodes, false);
            if (hits.length && hits[0].object.userData.labelText) {
              tooltip.textContent = hits[0].object.userData.labelText;
              tooltip.hidden = false;
            } else {
              tooltip.hidden = true;
            }
          }
        });
        mount.addEventListener('pointerleave', () => {
          if (tooltip) tooltip.hidden = true;
        });
        mount.addEventListener('click', (e) => {
          if (dragMoved) return;
          const rect = mount.getBoundingClientRect();
          pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -(((e.clientY - rect.top) / rect.height) * 2 - 1));
          raycaster.setFromCamera(pointer, camera);
          const hits = raycaster.intersectObjects(interactiveNodes, false);
          if (!hits.length) return;
          const key = hits[0].object.userData.awsKey;
          document.querySelector(`[data-aws="${key}"]`)?.click();
          if (key === 'vpc') setLayerMode('vpc');
          else if (key === 'public-subnet' || key === 'alb' || key === 'nat') setLayerMode('public');
          else if (key === 'private-subnet' || key === 'ec2' || key === 'rds') setLayerMode('private');
        });

        let renderer = null;
        let rafId = 0;
        let isMounted = false;
        let lastTime = performance.now();
        let waveT = 0;

        function mountAwsRenderer() {
          if (isMounted) return;
          const w = mount.clientWidth || 680;
          const h = mount.clientHeight || 360;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
          renderer.setSize(w, h);
          mount.innerHTML = '';
          mount.appendChild(renderer.domElement);
          isMounted = true;
          lastTime = performance.now();
          if (!rafId) rafId = requestAnimationFrame(animateAws);
        }

        function unmountAwsRenderer() {
          if (!isMounted) return;
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          try {
            renderer?.dispose();
            renderer?.forceContextLoss();
          } catch { }
          if (renderer?.domElement?.parentNode === mount) {
            mount.removeChild(renderer.domElement);
          }
          renderer = null;
          isMounted = false;
        }

        window.addEventListener('resize', () => {
          if (!renderer) return;
          const nw = mount.clientWidth || 680;
          const nh = mount.clientHeight || 360;
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
        });

        function animateAws(now) {
          rafId = 0;
          if (!isMounted || document.hidden || !renderer) return;
          const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
          lastTime = now;
          waveT += dt;

          worldGroup.rotation.y += (rotY - worldGroup.rotation.y) * 0.1;
          cpGroup.position.y += ((activeK8sLayer === 'cp' ? 0.95 : 0) - cpGroup.position.y) * 0.12;
          netGroup.position.y += ((activeK8sLayer === 'net' ? 0.95 : 0) - netGroup.position.y) * 0.12;
          workersGroup.position.y += ((activeK8sLayer === 'workers' ? 0.95 : 0) - workersGroup.position.y) * 0.12;
          worldGroup.rotation.x += (rotX - worldGroup.rotation.x) * 0.1;

          // Smooth Explode Layer offsets
          const pubY = state.activeLayer === 'public' ? 1.05 : state.exploded ? 0.65 : 0;
          const privY = state.activeLayer === 'private' ? 0.95 : state.exploded ? 0.3 : 0;
          const vpcY = state.activeLayer === 'vpc' ? -0.55 : state.exploded ? -0.35 : 0;
          publicLayer.position.y += (pubY - publicLayer.position.y) * 0.12;
          privateLayer.position.y += (privY - privateLayer.position.y) * 0.12;
          vpcLayer.position.y += (vpcY - vpcLayer.position.y) * 0.12;

          // App-1 health / launch visuals
          if (state.app1Health === 'failed') {
            ec2App1.capMat.color.setHex(cDanger());
            ec2App1.capMat.emissive.setHex(cDanger());
            ec2App1.mesh.scale.y += (0.55 - ec2App1.mesh.scale.y) * 0.15;
          } else if (state.app1Health === 'launching') {
            ec2App1.capMat.color.setHex(cGold());
            ec2App1.capMat.emissive.setHex(cGold());
            ec2App1.mesh.scale.y += (1.0 - ec2App1.mesh.scale.y) * 0.12;
          } else {
            ec2App1.capMat.color.setHex(cOk());
            ec2App1.capMat.emissive.setHex(cOk());
            ec2App1.mesh.scale.y += (1.0 - ec2App1.mesh.scale.y) * 0.15;
          }

          // Outbound NAT packet
          const outU = Math.max(0.001, Math.min(0.999, (waveT * 0.25) % 1));
          outboundPacket.position.copy(outboundCurve.getPointAt(outU));

          // Inbound Trace Request packet
          if (state.tracing) {
            state.traceProgress = Math.min(1, state.traceProgress + dt * 0.38);
            const curve = state.routeTarget === 'app1' ? inboundApp1Curve : inboundApp2Curve;
            const u = Math.max(0.001, Math.min(0.999, state.traceProgress));
            tracePacket.visible = true;
            tracePacket.position.copy(curve.getPointAt(u));
          } else {
            tracePacket.visible = false;
          }

          worldGroup.updateMatrixWorld();
          updateAwsLabels();
          renderer.render(scene, camera);
          rafId = requestAnimationFrame(animateAws);
        }

        webglManager.register('aws', stageBox, {
          activate: () => mountAwsRenderer(),
          deactivate: () => unmountAwsRenderer(),
          enabled: !archAwsPanel?.hidden && !narrowMq.matches,
        });

        narrowMq.addEventListener('change', (e) => {
          const isNarrow = e.matches;
          stageBox.hidden = isNarrow;
          if (fallback2d) fallback2d.hidden = !isNarrow;
          webglManager.setEnabled('aws', !isNarrow && !archAwsPanel?.hidden);
        });

        // Toggle WebGL when switching between AWS and Kubernetes tabs
        tabAwsBtn?.addEventListener('click', () => webglManager.setEnabled('aws', true));
        tabK8sBtn?.addEventListener('click', () => webglManager.setEnabled('aws', false));

        sceneContext = {
          setTheme(nextTheme) {
            state.isLight = nextTheme === 'light';
          },
        };
      } catch {
        stageBox.hidden = true;
        if (fallback2d) fallback2d.hidden = false;
        if (modeLabel) modeLabel.textContent = '2D Multi-AZ';
      }
    }

    bootAwsThree();

    return {
      setTheme(nextTheme) {
        state.isLight = nextTheme === 'light';
        if (sceneContext) sceneContext.setTheme(nextTheme);
      },
    };
  }

  aws3dApi = initAwsArchitecture3D();

  /* -------------------------------------------------------------
     11. Kubernetes Cluster 3D Topology (#archK8sPanel)
  ------------------------------------------------------------- */
  function initK8sArchitecture3D() {
    const stageBox = document.getElementById('k8sArch3dStage');
    const mount = document.getElementById('k8sArch3dMount');
    const labelsHost = document.getElementById('k8sArch3dLabels');
    const tooltip = document.getElementById('k8sArch3dTooltip');
    const fallback2d = document.getElementById('k8sArch2dFallback');
    const modeLabel = document.getElementById('k8s3dModeLabel');
    const archK8sPanel = document.getElementById('archK8sPanel');
    const tabAwsBtn = document.getElementById('tabAwsBtn');
    const tabK8sBtn = document.getElementById('tabK8sBtn');

    if (!stageBox || !mount) return;

    const narrowMq = window.matchMedia('(max-width: 767px)');
    const lowPower =
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) ||
      (navigator.deviceMemory && navigator.deviceMemory <= 2);

    const testWebgl = () => {
      try {
        const c = document.createElement('canvas');
        return Boolean(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
      } catch {
        return false;
      }
    };

    if (prefersReducedMotion || narrowMq.matches || lowPower || !testWebgl()) {
      stageBox.hidden = true;
      if (fallback2d) fallback2d.hidden = false;
      if (modeLabel) modeLabel.textContent = prefersReducedMotion ? '2D (Reduced Motion)' : '2D Cluster';
      return;
    }

    const readHex = (varName, fallback) => {
      const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
      return /^#[0-9a-fA-F]{6}$/.test(raw) ? parseInt(raw.slice(1), 16) : fallback;
    };

    async function bootK8sThree() {
      try {
        const THREE = await import('three');
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, (mount.clientWidth || 680) / 400, 0.1, 80);
        camera.position.set(0, 8.8, 10.6);
        camera.lookAt(0, 0.15, -0.15);
        camera.updateMatrixWorld();

        const ambient = new THREE.AmbientLight(0xffffff, 1.15);
        const keyLight = new THREE.DirectionalLight(0xfff4dd, 1.65);
        keyLight.position.set(5, 10, 6);
        const rimLight = new THREE.DirectionalLight(0xd7ac61, 0.9);
        rimLight.position.set(-5, 5, -4);
        scene.add(ambient, keyLight, rimLight);

        const worldGroup = new THREE.Group();
        worldGroup.rotation.y = -0.05;
        scene.add(worldGroup);

        const cpGroup = new THREE.Group();
        const netGroup = new THREE.Group();
        const workersGroup = new THREE.Group();
        worldGroup.add(cpGroup, netGroup, workersGroup);

        let activeK8sLayer = 'all';
        const k8sLayerPills = Array.from(document.querySelectorAll('[data-k8s-layer]'));
        const setK8sLayerMode = (layer) => {
          activeK8sLayer = activeK8sLayer === layer && layer !== 'all' ? 'all' : layer;
          k8sLayerPills.forEach((btn) => {
            btn.classList.toggle('is-active', btn.getAttribute('data-k8s-layer') === activeK8sLayer);
          });
        };
        k8sLayerPills.forEach((btn) => {
          btn.addEventListener('click', () => setK8sLayerMode(btn.getAttribute('data-k8s-layer') || 'all'));
        });

        const interactive = [];
        const tag = (mesh, k8sKey, title) => {
          mesh.userData.k8sKey = k8sKey;
          mesh.userData.title = title;
          interactive.push(mesh);
        };

        const cGold = () => readHex('--gold', 0xd7ac61);
        const cCard = () => readHex('--card', 0x1a1a1a);
        const cBg = () => readHex('--bg', 0x080808);
        const cSilver = () => readHex('--silver', 0xc0c0c0);
        const cOk = () => readHex('--ok', 0x22c55e);

        // Cluster Base
        const clusterBase = new THREE.Mesh(
          new THREE.BoxGeometry(8.8, 0.22, 5.4),
          new THREE.MeshStandardMaterial({ color: cBg(), metalness: 0.6, roughness: 0.32 })
        );
        clusterBase.position.set(0, -0.2, 0.1);
        clusterBase.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(8.84, 0.24, 5.44)), new THREE.LineBasicMaterial({ color: cGold(), transparent: true, opacity: 0.75 })));
        worldGroup.add(clusterBase);

        // Row 1: Control Plane
        const cpMesh = new THREE.Mesh(
          new THREE.BoxGeometry(4.8, 0.44, 0.9),
          new THREE.MeshStandardMaterial({ color: cCard(), metalness: 0.55, roughness: 0.25 })
        );
        cpMesh.position.set(0, 0.35, -2.0);
        cpMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(4.84, 0.46, 0.94)), new THREE.LineBasicMaterial({ color: cGold() })));
        tag(cpMesh, 'control-plane', 'Control Plane (API Server · Scheduler · etcd)');
        cpGroup.add(cpMesh);

        // Row 2: Ingress, Service, Deployment + HPA
        const makeNetNode = (x, key, title, borderHex) => {
          const m = new THREE.Mesh(
            new THREE.BoxGeometry(1.9, 0.42, 0.75),
            new THREE.MeshStandardMaterial({ color: cCard(), metalness: 0.5, roughness: 0.3 })
          );
          m.position.set(x, 0.34, -0.45);
          m.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.93, 0.44, 0.78)), new THREE.LineBasicMaterial({ color: borderHex })));
          tag(m, key, title);
          netGroup.add(m);
          return m;
        };
        makeNetNode(-2.6, 'ingress', 'Ingress Controller (TLS Routing)', cGold());
        makeNetNode(0, 'service', 'Kubernetes Services (ClusterIP)', cSilver());
        makeNetNode(2.6, 'deployment', 'Deployments + HPA (2–5 Pods)', cGold());

        // Row 3: Worker Node 01 & Worker Node 02 + 4 Pods
        [-2.15, 2.15].forEach((nx, idx) => {
          const worker = new THREE.Mesh(
            new THREE.BoxGeometry(3.8, 0.16, 2.0),
            new THREE.MeshStandardMaterial({ color: 0x191d28, metalness: 0.5, roughness: 0.35 })
          );
          worker.position.set(nx, 0.04, 1.55);
          worker.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(3.84, 0.18, 2.04)), new THREE.LineBasicMaterial({ color: cSilver(), transparent: true, opacity: 0.45 })));
          tag(worker, 'worker', idx === 0 ? 'Worker Node 01 (kubelet + containerd)' : 'Worker Node 02 (kubelet + containerd)');
          workersGroup.add(worker);
        });

        const makePod = (px, pz, label, capColor) => {
          const pod = new THREE.Mesh(
            new THREE.BoxGeometry(0.95, 0.62, 0.75),
            new THREE.MeshStandardMaterial({ color: cCard(), metalness: 0.45, roughness: 0.28 })
          );
          pod.position.set(px, 0.45, pz);
          const cap = new THREE.Mesh(
            new THREE.BoxGeometry(0.96, 0.1, 0.76),
            new THREE.MeshStandardMaterial({ color: capColor, emissive: capColor, emissiveIntensity: 0.75 })
          );
          cap.position.y = 0.33;
          pod.add(cap);
          tag(pod, 'pod', label);
          workersGroup.add(pod);
          return pod;
        };
        makePod(-3.0, 1.55, 'Pod: React Web', cOk());
        makePod(-1.3, 1.55, 'Pod: Spring API #1', 0x60a5fa);
        makePod(1.3, 1.55, 'Pod: Spring API #2', 0x60a5fa);
        makePod(3.0, 1.55, 'Pod + PVC: MariaDB', cGold());

        // Animated Traffic Flow Curve: Ingress -> Service -> Spring API -> MariaDB
        const flowCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-2.6, 0.62, -0.45),
          new THREE.Vector3(0, 0.62, -0.45),
          new THREE.Vector3(-1.3, 0.72, 1.55),
          new THREE.Vector3(1.3, 0.72, 1.55),
          new THREE.Vector3(3.0, 0.72, 1.55),
        ]);
        worldGroup.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(flowCurve, 44, 0.028, 8, false),
            new THREE.MeshBasicMaterial({ color: cGold(), transparent: true, opacity: 0.65 })
          )
        );
        const pkt1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), new THREE.MeshBasicMaterial({ color: cGold() }));
        const pkt2 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), new THREE.MeshBasicMaterial({ color: cSilver() }));
        worldGroup.add(pkt1, pkt2);

        // Projected DOM Labels
        const k8sLabelSpecs = [
          { text: 'Control Plane', pos: new THREE.Vector3(0, 0.85, -2.35) },
          { text: 'Ingress', pos: new THREE.Vector3(-2.6, 0.85, -0.75) },
          { text: 'Services', pos: new THREE.Vector3(0, 0.85, -0.75) },
          { text: 'Deploy + HPA', pos: new THREE.Vector3(2.6, 0.85, -0.75) },
          { text: 'React Web', pos: new THREE.Vector3(-3.0, 1.0, 1.7) },
          { text: 'API #1', pos: new THREE.Vector3(-1.3, 1.0, 1.7) },
          { text: 'API #2', pos: new THREE.Vector3(1.3, 1.0, 1.7) },
          { text: 'MariaDB + PVC', pos: new THREE.Vector3(3.0, 1.0, 1.7) },
        ];
        const labelEls = k8sLabelSpecs.map((spec) => {
          const el = document.createElement('div');
          el.className = 'scene-label';
          el.textContent = spec.text;
          labelsHost?.appendChild(el);
          return { ...spec, el };
        });

        function updateLabels() {
          if (!labelsHost) return;
          const w = mount.clientWidth || 680;
          const h = mount.clientHeight || 400;
          const tmp = new THREE.Vector3();
          labelEls.forEach((item) => {
            tmp.copy(item.pos).applyMatrix4(worldGroup.matrixWorld).project(camera);
            item.el.style.left = `${Math.min(w - 50, Math.max(50, (tmp.x * 0.5 + 0.5) * w))}px`;
            item.el.style.top = `${Math.min(h - 18, Math.max(18, (-tmp.y * 0.5 + 0.5) * h))}px`;
          });
        }

        // Drag to rotate + Click node to inspect
        let rotY = -0.05;
        let dragging = false;
        let dragStartX = 0;
        let dragBaseY = -0.05;
        let dragMoved = false;
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();

        mount.style.cursor = 'grab';
        mount.addEventListener('pointerdown', (e) => {
          dragging = true;
          dragMoved = false;
          dragStartX = e.clientX;
          dragBaseY = rotY;
          mount.style.cursor = 'grabbing';
        });
        window.addEventListener('pointerup', () => {
          if (!dragging) return;
          dragging = false;
          mount.style.cursor = 'grab';
        });
        mount.addEventListener('pointermove', (e) => {
          const rect = mount.getBoundingClientRect();
          if (dragging) {
            const dx = e.clientX - dragStartX;
            if (Math.abs(dx) > 4) dragMoved = true;
            rotY = Math.max(-0.9, Math.min(0.85, dragBaseY + dx * 0.006));
            return;
          }
          if (tooltip) {
            pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -(((e.clientY - rect.top) / rect.height) * 2 - 1));
            raycaster.setFromCamera(pointer, camera);
            const hits = raycaster.intersectObjects(interactive, false);
            if (hits.length && hits[0].object.userData.title) {
              tooltip.textContent = hits[0].object.userData.title;
              tooltip.hidden = false;
            } else {
              tooltip.hidden = true;
            }
          }
        });
        mount.addEventListener('click', (e) => {
          if (dragMoved) return;
          const rect = mount.getBoundingClientRect();
          pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -(((e.clientY - rect.top) / rect.height) * 2 - 1));
          raycaster.setFromCamera(pointer, camera);
          const hits = raycaster.intersectObjects(interactive, false);
          if (hits.length && hits[0].object.userData.k8sKey) {
            document.querySelector(`[data-k8s="${hits[0].object.userData.k8sKey}"]`)?.click();
          }
        });

        let renderer = null;
        let rafId = 0;
        let isMounted = false;
        let lastTime = performance.now();
        let waveT = 0;

        function mountK8sRenderer() {
          if (isMounted) return;
          const w = mount.clientWidth || 680;
          const h = mount.clientHeight || 400;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
          renderer.setSize(w, h);
          mount.innerHTML = '';
          mount.appendChild(renderer.domElement);
          isMounted = true;
          lastTime = performance.now();
          if (!rafId) rafId = requestAnimationFrame(animateK8s);
        }

        function unmountK8sRenderer() {
          if (!isMounted) return;
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          try {
            renderer?.dispose();
            renderer?.forceContextLoss();
          } catch { }
          if (renderer?.domElement?.parentNode === mount) {
            mount.removeChild(renderer.domElement);
          }
          renderer = null;
          isMounted = false;
        }

        window.addEventListener('resize', () => {
          if (!renderer) return;
          const nw = mount.clientWidth || 680;
          const nh = mount.clientHeight || 400;
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
        });

        function animateK8s(now) {
          rafId = 0;
          if (!isMounted || document.hidden || !renderer) return;
          const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
          lastTime = now;
          waveT += dt;

          worldGroup.rotation.y += (rotY - worldGroup.rotation.y) * 0.1;
          cpGroup.position.y += ((activeK8sLayer === 'cp' ? 0.95 : 0) - cpGroup.position.y) * 0.12;
          netGroup.position.y += ((activeK8sLayer === 'net' ? 0.95 : 0) - netGroup.position.y) * 0.12;
          workersGroup.position.y += ((activeK8sLayer === 'workers' ? 0.95 : 0) - workersGroup.position.y) * 0.12;
          const u1 = Math.max(0.001, Math.min(0.999, (waveT * 0.25) % 1));
          const u2 = Math.max(0.001, Math.min(0.999, (waveT * 0.25 + 0.5) % 1));
          pkt1.position.copy(flowCurve.getPointAt(u1));
          pkt2.position.copy(flowCurve.getPointAt(u2));

          worldGroup.updateMatrixWorld();
          updateLabels();
          renderer.render(scene, camera);
          rafId = requestAnimationFrame(animateK8s);
        }

        webglManager.register('k8s', stageBox, {
          activate: () => mountK8sRenderer(),
          deactivate: () => unmountK8sRenderer(),
          enabled: !archK8sPanel?.hidden && !narrowMq.matches,
        });

        tabAwsBtn?.addEventListener('click', () => webglManager.setEnabled('k8s', false));
        tabK8sBtn?.addEventListener('click', () => webglManager.setEnabled('k8s', true));

        narrowMq.addEventListener('change', (e) => {
          const isNarrow = e.matches;
          stageBox.hidden = isNarrow;
          if (fallback2d) fallback2d.hidden = !isNarrow;
          webglManager.setEnabled('k8s', !isNarrow && !archK8sPanel?.hidden);
        });
      } catch {
        stageBox.hidden = true;
        if (fallback2d) fallback2d.hidden = false;
        if (modeLabel) modeLabel.textContent = '2D Cluster';
      }
    }

    bootK8sThree();
  }

  initK8sArchitecture3D();
})();
