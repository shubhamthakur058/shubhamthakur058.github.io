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
  let waveApi = null;

  /* -------------------------------------------------------------
     1. Theme Persistence & Switcher
  ------------------------------------------------------------- */
  function applyTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    htmlEl.setAttribute('data-theme', next);
    localStorage.setItem('st-v2-theme', next);
    if (themeIcon) themeIcon.textContent = next === 'light' ? '☾' : '☀';
    if (themeMeta) themeMeta.setAttribute('content', next === 'light' ? '#FAFAF9' : '#09090D');
    if (sceneApi) sceneApi.setTheme(next);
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

  // Ensure clicking Home / brand / Back to top always scrolls smoothly to top
  document.querySelectorAll('a[href="#top"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      e.preventDefault();
      if (sideDrawer?.classList.contains('is-open')) setDrawerOpen(false);
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      document.querySelectorAll('#navLinks a, #drawerNav a').forEach((a) => {
        a.classList.toggle('is-active', a.getAttribute('href') === '#top');
      });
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
     5. DuoOps Pipeline Stage Inspector
  ------------------------------------------------------------- */
  const duoStagesEl = document.getElementById('duoStages');
  const duoConsoleEl = document.getElementById('duoConsole');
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

  if (duoStagesEl && duoConsoleEl) {
    duoStagesEl.querySelectorAll('.duo-stage').forEach((btn) => {
      btn.addEventListener('click', () => {
        duoStagesEl.querySelectorAll('.duo-stage').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        const key = btn.getAttribute('data-stage') || 'intake';
        const text = duoDetails[key] || duoDetails.intake;
        const splitAt = text.indexOf(']') + 1;
        duoConsoleEl.innerHTML = `<span class="gold">${text.slice(0, splitAt)}</span>${text.slice(splitAt)}`;
      });
    });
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
     6c. Scroll Reveal & Subtle 3D Card Tilt (prefers-reduced-motion safe)
  ------------------------------------------------------------- */
  const revealEls = document.querySelectorAll('.reveal');
  if (revealEls.length) {
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      revealEls.forEach((el) => el.classList.add('is-revealed'));
    } else {
      const revealObs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-revealed');
            revealObs.unobserve(entry.target);
          });
        },
        { threshold: 0.12 }
      );
      revealEls.forEach((el) => revealObs.observe(el));
    }
  }

  if (!prefersReducedMotion && window.matchMedia('(pointer: fine)').matches) {
    document.querySelectorAll('.tilt-card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
        card.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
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
            ? `rgba(245, 158, 11, ${alpha})`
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
        scene.fog = new THREE.FogExp2(state.isLight ? 0xece9e2 : 0x09090d, 0.036);

        const width = mount.clientWidth || 560;
        const height = mount.clientHeight || 332;
        const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 80);

        const introStartPos = new THREE.Vector3(0, 8.2, 16.5);
        const restPos = isMobile ? new THREE.Vector3(0, 4.9, 13.6) : new THREE.Vector3(0, 4.5, 11.8);
        const zoomIncidentPos = new THREE.Vector3(0.95, 3.8, 9.2);
        camera.position.copy(introStartPos);
        const lookAtTarget = new THREE.Vector3(0, 0.45, 0);
        camera.lookAt(lookAtTarget);

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
        renderer.setSize(width, height);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;
        mount.appendChild(renderer.domElement);

        // Postprocessing with controlled bloom (dark mode + desktop only)
        const composer = new EffectComposer(renderer);
        const renderPass = new RenderPass(scene, camera);
        composer.addPass(renderPass);
        const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.28, 0.45, 0.78);
        composer.addPass(bloomPass);
        composer.addPass(new OutputPass());

        let useBloom = !isMobile && !state.isLight;

        // Lighting
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.78);
        const keyLight = new THREE.DirectionalLight(0xfff4dd, 1.5);
        keyLight.position.set(5, 9, 6);
        const rimLight = new THREE.DirectionalLight(0xf59e0b, 0.9);
        rimLight.position.set(-6, 4, -5);
        scene.add(ambientLight, keyLight, rimLight);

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
            ctx.fillStyle = '#F5F5F4';
            ctx.beginPath();
            ctx.arc(0, 8, 56, 0, Math.PI * 2);
            ctx.fill();
            // Octocat ears & head notch cutout
            ctx.beginPath();
            ctx.moveTo(-42, -28);
            ctx.lineTo(-48, -58);
            ctx.lineTo(-16, -40);
            ctx.moveTo(42, -28);
            ctx.lineTo(48, -58);
            ctx.lineTo(16, -40);
            ctx.fill();
            ctx.fillStyle = '#121218';
            ctx.beginPath();
            ctx.ellipse(0, 6, 36, 26, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#F5F5F4';
            ctx.beginPath();
            ctx.arc(-14, 4, 6, 0, Math.PI * 2);
            ctx.arc(14, 4, 6, 0, Math.PI * 2);
            ctx.fill();
          } else if (kind === 'cicd') {
            ctx.strokeStyle = '#F5F5F4';
            ctx.lineWidth = 14;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.bezierCurveTo(-5, -42, -68, -42, -68, 0);
            ctx.bezierCurveTo(-68, 42, -5, 42, 0, 0);
            ctx.bezierCurveTo(5, -42, 68, -42, 68, 0);
            ctx.bezierCurveTo(68, 42, 5, 42, 0, 0);
            ctx.stroke();
          } else if (kind === 'monitoring') {
            // Grafana swirl
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 12;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(0, 0, 48, 0.3, Math.PI * 1.85);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(4, 2, 27, 0.8, Math.PI * 2.1);
            ctx.stroke();
            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.arc(0, 0, 9, 0, Math.PI * 2);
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

        // Elevated Obsidian Platform Base & Gold Rim
        const baseGeo = new THREE.BoxGeometry(10.8, 0.36, 4.8);
        const baseMat = new THREE.MeshStandardMaterial({
          color: 0x101016,
          metalness: 0.72,
          roughness: 0.3,
        });
        const baseMesh = new THREE.Mesh(baseGeo, baseMat);
        baseMesh.position.y = -0.3;
        worldGroup.add(baseMesh);

        const rimGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(10.86, 0.38, 4.86));
        const rimMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.75 });
        const rimMesh = new THREE.LineSegments(rimGeo, rimMat);
        rimMesh.position.y = -0.3;
        worldGroup.add(rimMesh);

        // Soft Glowing Floor Grid under Platform
        const gridHelper = new THREE.GridHelper(18, 22, 0xf59e0b, 0x262632);
        gridHelper.position.y = -0.52;
        gridHelper.material.transparent = true;
        gridHelper.material.opacity = 0.25;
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
          tagMesh(slab, labelText);
          group.add(slab);

          const padGeo = new THREE.BoxGeometry(1.62, 0.1, 1.25);
          const padMat = new THREE.MeshStandardMaterial({ color: 0x161620, metalness: 0.6, roughness: 0.35 });
          const pad = new THREE.Mesh(padGeo, padMat);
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
          new THREE.TorusGeometry(1.74, 0.045, 16, 64),
          new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xf59e0b,
            emissiveIntensity: 1.15,
            roughness: 0.2,
          })
        );
        goldRingMesh.rotation.x = Math.PI / 2;
        goldRingMesh.position.y = 0.08;
        k8sGroup.add(goldRingMesh);

        // 3 Lit Pod Towers
        function createPodTower(px, pz, height, labelText, initialMatColor = 0xc0c0c0) {
          const podG = new THREE.Group();
          podG.position.set(px, height / 2 + 0.12, pz);
          const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1c212c, metalness: 0.55, roughness: 0.3 });
          const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, height, 0.55), bodyMat);
          const capMat = new THREE.MeshStandardMaterial({
            color: initialMatColor,
            emissive: initialMatColor,
            emissiveIntensity: 0.75,
            roughness: 0.2,
          });
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.12, 0.57), capMat);
          cap.position.y = height / 2 + 0.06;
          tagMesh(body, labelText);
          tagMesh(cap, labelText);
          podG.add(body, cap);
          k8sGroup.add(podG);
          return { group: podG, bodyMat, capMat, baseHeight: height };
        }

        const podAuth = createPodTower(-0.78, 0.35, 0.92, 'Pod: auth-service (Healthy)', 0x60a5fa);
        const podApi = createPodTower(0.0, -0.35, 1.12, 'Pod: api-gateway (Healthy)', 0x60a5fa);
        const podCanary = createPodTower(0.82, 0.32, 0.9, 'Pod: v2-canary (Deploy Target)', 0xf59e0b);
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
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.0 })
        );
        const droneHalo = new THREE.Mesh(
          new THREE.TorusGeometry(0.36, 0.025, 10, 32),
          new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.9 })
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
          color: 0xf59e0b,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.65,
          transparent: true,
          opacity: 0.72,
        });
        worldGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        const ambientPackets = [0.08, 0.42, 0.74].map((offset) => {
          const p = new THREE.Mesh(
            new THREE.SphereGeometry(0.085, 12, 12),
            new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 1.4 })
          );
          worldGroup.add(p);
          return { mesh: p, offset };
        });

        const deployPacket = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 16, 16),
          new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf59e0b, emissiveIntensity: 1.7 })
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

        // Mouse Parallax + Drag-to-Orbit + Raycast Tooltip
        let targetRotY = -0.08;
        let targetRotX = 0.03;
        let isDragging3d = false;
        let dragStartX = 0;
        let dragBaseRotY = -0.08;
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();

        // Add subtle 3D orbital halo & corner hardware pillars for depth
        const orbitHalo = new THREE.Mesh(
          new THREE.TorusGeometry(2.1, 0.018, 12, 72),
          new THREE.MeshStandardMaterial({ color: 0xc0c0c0, emissive: 0xf59e0b, emissiveIntensity: 0.45, transparent: true, opacity: 0.65 })
        );
        orbitHalo.rotation.x = Math.PI / 2.25;
        orbitHalo.position.y = 0.9;
        k8sGroup.add(orbitHalo);

        mount.style.cursor = 'grab';
        mount.addEventListener('pointerdown', (e) => {
          isDragging3d = true;
          dragStartX = e.clientX;
          dragBaseRotY = targetRotY;
          mount.style.cursor = 'grabbing';
        });
        window.addEventListener('pointerup', () => {
          if (!isDragging3d) return;
          isDragging3d = false;
          mount.style.cursor = 'grab';
        });

        mount.addEventListener('pointermove', (e) => {
          const rect = mount.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
          if (isDragging3d) {
            targetRotY = Math.max(-0.85, Math.min(0.75, dragBaseRotY + (e.clientX - dragStartX) * 0.006));
          } else {
            targetRotY = -0.08 + nx * 0.14;
          }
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
          if (!state.inViewport || document.hidden) return;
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
          orbitHalo.rotation.z = waveT * 0.35;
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

        rafId = requestAnimationFrame(animate);

        if ('IntersectionObserver' in window) {
          const stageObs = new IntersectionObserver((entries) => {
            state.inViewport = entries[0]?.isIntersecting ?? true;
            if (state.inViewport && !rafId) {
              lastTime = performance.now();
              rafId = requestAnimationFrame(animate);
            }
          });
          stageObs.observe(stageWrap);
        }

        document.addEventListener('visibilitychange', () => {
          if (!document.hidden && state.inViewport && !rafId) {
            lastTime = performance.now();
            rafId = requestAnimationFrame(animate);
          }
        });

        sceneContext = {
          setTheme(nextTheme) {
            state.isLight = nextTheme === 'light';
            useBloom = !isMobile && !state.isLight;
            scene.fog.color.setHex(state.isLight ? 0xece9e2 : 0x09090d);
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
})();
