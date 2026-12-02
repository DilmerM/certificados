var CertApp = window.CertApp || {};

function formatDate(dateStr) {
  if (!dateStr) return '';
  var months = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  var parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  var d = parseInt(parts[2], 10);
  var m = parseInt(parts[1], 10) - 1;
  var y = parts[0];
  return d + ' de ' + months[m] + ' de ' + y;
}

function getCategoryLabel(catId) {
  if (!catId) return '';
  var cats = (window.EXPORTED_DATA && window.EXPORTED_DATA.categories) || [];
  for (var i = 0; i < cats.length; i++) {
    if (cats[i].id === catId) return cats[i].label;
  }
  return catId;
}

CertApp.CertificateModal = function(props) {
  var certificate = props.certificate;
  var onClose = props.onClose;
  var onEdit = props.onEdit;
  var onNext = props.onNext;
  var onPrev = props.onPrev;
  var isAuthenticated = props.isAuthenticated;

  var MIN_ZOOM = 1;
  var MAX_ZOOM = 3.5;
  var ZOOM_STEP = 0.5;

  var zoomState = React.useState(1);
  var zoom = zoomState[0];
  var setZoom = zoomState[1];

  var panState = React.useState({ x: 0, y: 0 });
  var pan = panState[0];
  var setPan = panState[1];

  var draggingState = React.useState(false);
  var isDragging = draggingState[0];
  var setIsDragging = draggingState[1];

  var viewerRef = React.useRef(null);
  var imgRef = React.useRef(null);
  var zoomRef = React.useRef(1);
  var panRef = React.useRef({ x: 0, y: 0 });
  var dragRef = React.useRef({ active: false, startX: 0, startY: 0, originX: 0, originY: 0, moved: false });
  var pinchRef = React.useRef({ active: false, startDist: 0, startZoom: 1 });

  zoomRef.current = zoom;
  panRef.current = pan;

  function clampPan(nextPan, scale) {
    if (scale <= 1 || !viewerRef.current || !imgRef.current) {
      return { x: 0, y: 0 };
    }
    var viewerW = viewerRef.current.clientWidth;
    var viewerH = viewerRef.current.clientHeight;
    var imgW = imgRef.current.offsetWidth * scale;
    var imgH = imgRef.current.offsetHeight * scale;
    var maxX = Math.max(0, (imgW - viewerW) / 2 + 24);
    var maxY = Math.max(0, (imgH - viewerH) / 2 + 24);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextPan.x)),
      y: Math.max(-maxY, Math.min(maxY, nextPan.y))
    };
  }

  function applyZoom(targetScale, focalX, focalY) {
    var clamped = Math.round(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetScale)) * 100) / 100;
    var prevScale = zoomRef.current;

    if (clamped <= 1) {
      zoomRef.current = 1;
      panRef.current = { x: 0, y: 0 };
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }

    var nextPan = panRef.current;
    if (typeof focalX === 'number' && typeof focalY === 'number' && viewerRef.current) {
      var rect = viewerRef.current.getBoundingClientRect();
      var cx = rect.left + rect.width / 2;
      var cy = rect.top + rect.height / 2;
      var dx = focalX - cx;
      var dy = focalY - cy;
      var ratio = clamped / prevScale;
      nextPan = {
        x: dx - (dx - panRef.current.x) * ratio,
        y: dy - (dy - panRef.current.y) * ratio
      };
    } else if (prevScale > 0) {
      var scaleRatio = clamped / prevScale;
      nextPan = {
        x: panRef.current.x * scaleRatio,
        y: panRef.current.y * scaleRatio
      };
    }

    var boundedPan = clampPan(nextPan, clamped);
    zoomRef.current = clamped;
    panRef.current = boundedPan;
    setZoom(clamped);
    setPan(boundedPan);
  }

  // Reiniciar zoom al cambiar de certificado
  React.useEffect(function() {
    zoomRef.current = 1;
    panRef.current = { x: 0, y: 0 };
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
    dragRef.current.active = false;
    pinchRef.current.active = false;
  }, [certificate && certificate.id]);

  // Zoom con rueda del ratón (listener no pasivo para evitar scroll del modal)
  React.useEffect(function() {
    var el = viewerRef.current;
    if (!el || !certificate) return;
    function handleWheel(e) {
      e.preventDefault();
      var delta = e.deltaY < 0 ? 0.25 : -0.25;
      applyZoom(zoomRef.current + delta, e.clientX, e.clientY);
    }
    el.addEventListener('wheel', handleWheel, { passive: false });
    return function() {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [certificate]);

  // Arrastre global con ratón cuando está en zoom
  React.useEffect(function() {
    function handleMouseMove(e) {
      if (!dragRef.current.active) return;
      var dx = e.clientX - dragRef.current.startX;
      var dy = e.clientY - dragRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        dragRef.current.moved = true;
      }
      if (zoomRef.current > 1) {
        setPan(clampPan({
          x: dragRef.current.originX + dx,
          y: dragRef.current.originY + dy
        }, zoomRef.current));
      }
    }
    function handleMouseUp() {
      if (dragRef.current.active) {
        dragRef.current.active = false;
        setIsDragging(false);
      }
    }
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return function() {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  React.useEffect(function() {
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && onPrev) onPrev();
      if (e.key === 'ArrowRight' && onNext) onNext();
      if (e.key === '+' || e.key === '=') applyZoom(zoomRef.current + ZOOM_STEP);
      if (e.key === '-') applyZoom(zoomRef.current - ZOOM_STEP);
      if (e.key === '0') applyZoom(1);
    }

    var supportsGutter = window.CSS && CSS.supports && CSS.supports('scrollbar-gutter', 'stable');
    var scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    var originalOverflow = document.body.style.overflow;
    var originalPaddingRight = document.body.style.paddingRight;

    if (!supportsGutter && scrollbarWidth > 0) {
      document.body.style.paddingRight = scrollbarWidth + 'px';
    }
    document.body.style.overflow = 'hidden';

    window.addEventListener('keydown', handleKeyDown);
    return function() {
      document.body.style.overflow = originalOverflow;
      if (!supportsGutter && scrollbarWidth > 0) {
        document.body.style.paddingRight = originalPaddingRight;
      }
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, onNext, onPrev]);

  if (!certificate) return null;

  function handleEdit() {
    if (onEdit) onEdit(certificate);
  }

  function handleBackdropClick(e) {
    if (e.target === e.currentTarget) {
      onClose();
    }
  }

  function handleMouseDown(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: panRef.current.x,
      originY: panRef.current.y,
      moved: false
    };
    if (zoomRef.current > 1) {
      setIsDragging(true);
    }
  }

  function handleImageClick(e) {
    e.stopPropagation();
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    if (zoomRef.current > 1) {
      applyZoom(1);
    } else {
      applyZoom(2, e.clientX, e.clientY);
    }
  }

  function getTouchDistance(touches) {
    var dx = touches[0].clientX - touches[1].clientX;
    var dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function handleTouchStart(e) {
    if (e.touches.length === 2) {
      pinchRef.current = {
        active: true,
        startDist: getTouchDistance(e.touches),
        startZoom: zoomRef.current
      };
      dragRef.current.active = false;
      dragRef.current.moved = true;
      setIsDragging(false);
    } else if (e.touches.length === 1) {
      var t = e.touches[0];
      dragRef.current = {
        active: true,
        startX: t.clientX,
        startY: t.clientY,
        originX: panRef.current.x,
        originY: panRef.current.y,
        moved: false
      };
      if (zoomRef.current > 1) {
        setIsDragging(true);
      }
    }
  }

  function handleTouchMove(e) {
    if (pinchRef.current.active && e.touches.length === 2) {
      var dist = getTouchDistance(e.touches);
      if (pinchRef.current.startDist > 0) {
        var midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        var midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        var nextScale = pinchRef.current.startZoom * (dist / pinchRef.current.startDist);
        applyZoom(nextScale, midX, midY);
      }
    } else if (dragRef.current.active && e.touches.length === 1 && zoomRef.current > 1) {
      var t = e.touches[0];
      var dx = t.clientX - dragRef.current.startX;
      var dy = t.clientY - dragRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        dragRef.current.moved = true;
      }
      setPan(clampPan({
        x: dragRef.current.originX + dx,
        y: dragRef.current.originY + dy
      }, zoomRef.current));
    }
  }

  function handleTouchEnd(e) {
    if (e.touches.length < 2) {
      pinchRef.current.active = false;
    }
    if (e.touches.length === 0) {
      dragRef.current.active = false;
      setIsDragging(false);
    }
  }

  var zoomPercent = Math.round(zoom * 100);

  return (
    <div className="modal-backdrop anim-fade-in" onClick={handleBackdropClick} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      <button onClick={onClose} style={{ position: 'absolute', top: '20px', right: '20px', background: 'none', border: 'none', color: 'white', fontSize: '24px', cursor: 'pointer', display: 'flex', padding: '10px', zIndex: 5 }} aria-label="Cerrar"><iconify-icon icon="ph:x-bold"></iconify-icon></button>
      
      {onPrev && <button onClick={onPrev} style={{ position: 'absolute', left: '20px', background: 'none', border: 'none', color: 'white', fontSize: '48px', cursor: 'pointer', display: 'flex', zIndex: 5 }} aria-label="Anterior"><iconify-icon icon="ph:caret-left-bold"></iconify-icon></button>}
      
      <div 
        className="modal-content" 
        style={{ 
          background: 'var(--bg-secondary)', 
          color: 'var(--text-primary)', 
          maxWidth: '860px', 
          width: '92%', 
          maxHeight: '90vh', 
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '8px', 
          border: '1px solid var(--border-medium)', 
          boxShadow: 'var(--depth-floating)',
          overflow: 'hidden'
        }}
      >
        <div style={{ flex: '1 1 auto', overflowY: 'auto', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <div
            ref={viewerRef}
            className="cert-modal__viewer"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <img 
              ref={imgRef}
              src={certificate.url} 
              alt={certificate.title} 
              className="cert-modal__img"
              draggable={false}
              onMouseDown={handleMouseDown}
              onClick={handleImageClick}
              style={{ 
                transform: 'translate3d(' + pan.x + 'px, ' + pan.y + 'px, 0) scale(' + zoom + ')',
                transition: isDragging ? 'none' : 'transform 0.18s ease-out',
                cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in'
              }} 
            />

            {/* Controles flotantes de Zoom */}
            <div
              className="cert-modal__zoom-bar"
              onClick={function(e) { e.stopPropagation(); }}
              onMouseDown={function(e) { e.stopPropagation(); }}
              onTouchStart={function(e) { e.stopPropagation(); }}
            >
              <button
                type="button"
                className="cert-modal__zoom-btn"
                onClick={function() { applyZoom(zoomRef.current - ZOOM_STEP); }}
                disabled={zoom <= MIN_ZOOM}
                aria-label="Alejar"
                title="Alejar (-)"
              >
                <i className="fa-solid fa-magnifying-glass-minus" aria-hidden="true"></i>
              </button>
              <button
                type="button"
                className="cert-modal__zoom-level"
                onClick={function() { applyZoom(zoomRef.current > 1 ? 1 : 2); }}
                title={zoom > 1 ? "Restablecer zoom (0)" : "Acercar al 200%"}
                aria-label={"Nivel de zoom " + zoomPercent + "%"}
              >
                {zoomPercent}%
              </button>
              <button
                type="button"
                className="cert-modal__zoom-btn"
                onClick={function() { applyZoom(zoomRef.current + ZOOM_STEP); }}
                disabled={zoom >= MAX_ZOOM}
                aria-label="Acercar"
                title="Acercar (+)"
              >
                <i className="fa-solid fa-magnifying-glass-plus" aria-hidden="true"></i>
              </button>
            </div>
          </div>

          <div style={{ padding: '20px 24px' }}>
            <h2 style={{ margin: '0 0 8px', fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.3 }}>{certificate.title}</h2>
            <div style={{ margin: '0 0 16px', color: 'var(--text-secondary)', fontSize: '0.88rem', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontWeight: 600, color: 'var(--accent-primary)' }}>{getCategoryLabel(certificate.category)}</span>
              {certificate.institution && <span>· {certificate.institution}</span>}
              {certificate.date && <span>· {formatDate(certificate.date)}</span>}
            </div>
            {onEdit && (
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <button 
                  onClick={handleEdit} 
                  title={!isAuthenticated ? "Requiere contraseña de administrador" : "Editar certificado"}
                  style={{ 
                    padding: '9px 16px', 
                    cursor: 'pointer', 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '8px',
                    borderRadius: '6px',
                    backgroundColor: 'transparent',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-medium)',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <iconify-icon icon={!isAuthenticated ? "ph:lock-simple-bold" : "ph:pencil-simple-bold"}></iconify-icon> 
                  Editar
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {onNext && <button onClick={onNext} style={{ position: 'absolute', right: '20px', background: 'none', border: 'none', color: 'white', fontSize: '48px', cursor: 'pointer', display: 'flex', zIndex: 5 }} aria-label="Siguiente"><iconify-icon icon="ph:caret-right-bold"></iconify-icon></button>}
    </div>
  );
};

window.CertApp = CertApp;
