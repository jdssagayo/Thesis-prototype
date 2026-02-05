// ==========================================
// 1. GLOBAL SETTINGS & VARIABLES
// ==========================================
const API_URL = "http://localhost:8000"; // Your Python Backend URL
let currentStream = null;
let isScanning = false;
let scanInterval = null;

// ==========================================
// 2. UI NAVIGATION & SIDEBAR
// ==========================================

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    const toggleIcon = document.getElementById('sidebar-toggle-icon');
    
    // Get all the text elements we need to hide/show
    const texts = document.querySelectorAll('.sidebar-text');
    const header = document.getElementById('sidebar-header');
    const navItems = document.querySelectorAll('.nav-item');
    const footer = document.getElementById('sidebar-footer');

    // ==========================================
    // SCENARIO 1: MOBILE (Phone)
    // ==========================================
    if (window.innerWidth < 768) {
        if (sidebar) sidebar.classList.toggle('-translate-x-full');
        if (overlay) overlay.classList.toggle('hidden');
    } 
    
    // ==========================================
    // SCENARIO 2: DESKTOP (Computer) -> THIS WAS MISSING!
    // ==========================================
    else {
        if (!sidebar) return;

        // Check: Is the sidebar currently BIG (Expanded)?
        const isExpanded = sidebar.classList.contains('w-64');

        if (isExpanded) {
            // === SHRINK IT (Mini Mode) ===
            sidebar.classList.remove('w-64');
            sidebar.classList.add('w-20'); // Make it thin (80px)
            
            // Hide all the text
            texts.forEach(t => t.classList.add('hidden'));
            
            // Center the icons so they look nice
            if(header) {
                header.classList.remove('gap-4', 'p-4');
                header.classList.add('justify-center', 'py-4');
            }
            navItems.forEach(item => item.classList.add('justify-center'));
            if(footer) {
                footer.classList.remove('p-4');
                footer.classList.add('py-4', 'flex', 'justify-center');
            }

            // Change the menu icon to an arrow
            if(toggleIcon) {
                toggleIcon.classList.remove('fa-bars');
                toggleIcon.classList.add('fa-arrow-right');
            }
            
        } else {
            // === EXPAND IT (Normal Mode) ===
            sidebar.classList.remove('w-20');
            sidebar.classList.add('w-64'); // Make it wide (256px)
            
            // Show the text again
            setTimeout(() => {
                texts.forEach(t => t.classList.remove('hidden'));
            }, 150);

            // Put alignment back to normal (Left aligned)
            if(header) {
                header.classList.add('gap-4', 'p-4');
                header.classList.remove('justify-center', 'py-4');
            }
            navItems.forEach(item => item.classList.remove('justify-center'));
            if(footer) {
                footer.classList.add('p-4');
                footer.classList.remove('py-4', 'flex', 'justify-center');
            }

            // Change arrow back to menu icon
            if(toggleIcon) {
                toggleIcon.classList.remove('fa-arrow-right');
                toggleIcon.classList.add('fa-bars');
            }
        }
    }
}

function showSection(sectionId) {
    console.log("Navigating to:", sectionId); // Debugging check

    // 1. Hide ALL Placeholders
    const sections = ['scanner', 'upload', 'assistant'];
    sections.forEach(id => {
        // Try to find the component placeholder (e.g., 'scanner-placeholder')
        const placeholder = document.getElementById(`${id}-placeholder`);
        if (placeholder) {
            placeholder.classList.add('hidden'); // Hide it
        }
        
        // Remove 'active' styles from ALL sidebar links
        // (We search by the onclick attribute to find the right link)
        const link = document.querySelector(`a[onclick*="'${id}'"]`);
        if (link) {
            link.classList.remove('active', 'bg-white/10', 'text-white'); // Remove active highlight
            // Reset to default text color if needed
            const icon = link.querySelector('i');
            if(icon) icon.classList.remove('text-emerald-400');
        }
    });

    // 2. Show the SELECTED Placeholder
    const targetPlaceholder = document.getElementById(`${sectionId}-placeholder`);
    if (targetPlaceholder) {
        targetPlaceholder.classList.remove('hidden'); // Show it
    } else {
        console.error(`Could not find element: #${sectionId}-placeholder`);
    }

    // 3. Highlight the Sidebar Link
    const activeLink = document.querySelector(`a[onclick*="'${sectionId}'"]`);
    if (activeLink) {
        activeLink.classList.add('active', 'bg-white/10', 'text-white');
        const icon = activeLink.querySelector('i');
        if(icon) icon.classList.add('text-emerald-400');
    }

    // 4. Special Case: Stop Camera if not in Scanner
    if (sectionId !== 'scanner') {
        if (typeof stopCamera === 'function') stopCamera();
    }
}

// ==========================================
// 3. CAMERA & REAL-TIME SCANNING
// ==========================================

async function startCamera() {
    const video = document.getElementById('camera-feed');
    const placeholder = document.getElementById('camera-placeholder');
    const controls = document.getElementById('camera-controls');

    if (!video) return console.error("Video element not found!");

    try {
        // Request Camera Access
        currentStream = await navigator.mediaDevices.getUserMedia({ 
            video: { facingMode: "environment", width: { ideal: 640 } } 
        });
        
        video.srcObject = currentStream;
        
        // Update UI: Hide placeholder, Show video & controls
        if (placeholder) placeholder.classList.add('hidden');
        if (controls) controls.classList.remove('hidden');
        
        console.log("✅ Camera started");

    } catch (err) {
        console.error("Error accessing camera:", err);
        alert("Could not access camera. Please allow permissions.");
    }
}

function stopCamera() {
    // 1. Stop the actual camera hardware
    if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop());
        currentStream = null;
    }
    
    // 2. Stop the scanning loop (if running)
    isScanning = false;
    clearInterval(scanInterval);

    // 3. Reset the UI elements
    const video = document.getElementById('camera-feed');
    const placeholder = document.getElementById('camera-placeholder');
    const controls = document.getElementById('camera-controls');
    const overlay = document.getElementById('scan-overlay');
    
    // Clear video source
    if (video) video.srcObject = null;
    
    // Hide controls and overlay
    if (controls) controls.classList.add('hidden');
    if (overlay) overlay.classList.add('hidden');
    
    // Show the "Start Camera" button again
    if (placeholder) placeholder.classList.remove('hidden');
    
    // Clear any drawn boxes
    clearBoundingBoxes();
}

// ==========================================
// 4. DRAWING BOXES (VISUALIZATION)
// ==========================================

function drawBoundingBoxes(detections, container) {
    clearBoundingBoxes(); // Clear old boxes

    if (!detections) return;

    detections.forEach(det => {
        const box = document.createElement('div');
        box.className = 'bounding-box absolute border-2 border-pine-500 z-20';
        
        const label = document.createElement('span');
        label.className = 'bounding-box-label bg-pine-600 text-white text-xs px-1 rounded-sm absolute -top-5 left-0';
        label.innerText = `${det.label} (${Math.round(det.confidence * 100)}%)`;
        
        box.appendChild(label);
        container.appendChild(box);
    });
}

function clearBoundingBoxes() {
    document.querySelectorAll('.bounding-box').forEach(el => el.remove());
}

function updateDetectionList(detections) {
    const countEl = document.getElementById('scan-count');
    const listEl = document.getElementById('scanner-results-container');
    const emptyState = document.getElementById('scanner-empty-state');
    
    // Update Count
    if (countEl) countEl.innerText = `${detections.length} ITEMS`;
    
    // Handle Empty State
    if (detections.length === 0) {
        if (listEl) listEl.innerHTML = '';
        if (emptyState) {
             listEl.appendChild(emptyState);
             emptyState.classList.remove('hidden');
        }
        return;
    }

    // Render Items (Dark Mode Style)
    if (listEl) {
        listEl.innerHTML = ''; // Clear list
        
        detections.forEach(det => {
            const item = document.createElement('div');
            
            // DARK MODE CLASSES: Dark bg, subtle border, light text
            item.className = 'p-3 bg-white/5 border border-white/10 rounded-xl flex justify-between items-center animate-fade-in-up hover:bg-white/10 transition-colors';
            
            item.innerHTML = `
                <div class="flex items-center gap-3">
                    <div class="w-2.5 h-2.5 rounded-full ${det.label === 'Biodegradable' ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]' : 'bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.6)]'}"></div>
                    <span class="font-medium text-gray-200">${det.label}</span>
                </div>
                <div class="flex items-center gap-3">
                    <span class="text-xs text-gray-500 font-mono border border-white/5 px-2 py-1 rounded bg-black/20">
                        ${Math.round(det.confidence * 100)}%
                    </span>
                </div>
            `;
            listEl.appendChild(item);
        });
    }
}
// ==========================================
// 5. UPLOAD & PREVIEW LOGIC
// ==========================================

function handleImageUpload(event) {
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const preview = document.getElementById('uploaded-preview');
            const dropZone = document.getElementById('drop-zone');
            const canvasContainer = document.getElementById('image-canvas-container');
            
            preview.src = e.target.result;
            dropZone.classList.add('hidden');
            canvasContainer.classList.remove('hidden');
            
            // Send to backend for analysis
            uploadImageToBackend(file);
        }
        reader.readAsDataURL(file);
    }
}

async function uploadImageToBackend(file) {
    const formData = new FormData();
    formData.append('file', file);
    const modelType = document.getElementById('model-select').value; 

    try {
        const response = await fetch(`${API_URL}/detect?model_type=${modelType}`, {
            method: 'POST',
            body: formData
        });
        const data = await response.json();
        
        const resultsDiv = document.getElementById('upload-results');
        resultsDiv.classList.remove('hidden');
        resultsDiv.innerHTML = `<p>Detected <strong>${data.detections.length}</strong> objects using ${modelType}.</p>`;
    } catch (err) {
        console.error("Upload Error:", err);
        alert("Server error. Is Python running?");
    }
}

// ==========================================
// 9. UPLOAD RESET LOGIC
// ==========================================
function resetUpload() {
    console.log("Resetting upload..."); // Debug check

    const dropZone = document.getElementById('drop-zone');
    const canvasContainer = document.getElementById('image-canvas-container');
    const fileInput = document.getElementById('file-upload');
    const preview = document.getElementById('uploaded-preview');
    const results = document.getElementById('upload-results');

    // 1. Show the Drop Zone again
    if (dropZone) dropZone.classList.remove('hidden');

    // 2. Hide the Preview Container
    if (canvasContainer) canvasContainer.classList.add('hidden');

    // 3. Hide the Results (if any)
    if (results) results.classList.add('hidden');
    
    // 4. Clear the file input and image source
    if (fileInput) fileInput.value = '';
    if (preview) {
        preview.src = '';
        preview.classList.add('opacity-0'); // Reset animation state
    }
}

// ==========================================
// 6. CHAT / ASSISTANT LOGIC
// ==========================================

function handleChatSubmit(event) {
    event.preventDefault();
    const input = document.getElementById('chat-input');
    const history = document.getElementById('chat-history');
    const userText = input.value.trim();

    if (!userText) return;

    history.innerHTML += `
        <div class="flex flex-col gap-1 items-end animate-fade-in-up">
            <div class="msg-user text-sm md:text-base">
                ${userText}
            </div>
            <span class="text-[10px] text-slate-400 font-medium mr-2">You • Just now</span>
        </div>
    `;

    input.value = '';
    history.scrollTop = history.scrollHeight;

    setTimeout(() => {
        history.innerHTML += `
            <div class="flex flex-col gap-1 items-start animate-fade-in-up">
                <div class="msg-ai px-5 py-3.5 text-sm md:text-base max-w-[85%]">
                    I am simulating a response about "${userText}". <br>
                    (Connect this to backend logic to get real Gemini answers!)
                </div>
                <span class="text-[10px] text-slate-400 font-medium ml-2">EcoBot • Just now</span>
            </div>
        `;
        history.scrollTop = history.scrollHeight;
    }, 1000);
}

function toggleAutoScan(checkbox) {
    const overlay = document.getElementById('scan-overlay');
    if (checkbox.checked) {
        isScanning = true;
        if(overlay) overlay.classList.remove('hidden');
        scanInterval = setInterval(() => { console.log("Scanning..."); }, 500); // Mock scan
    } else {
        isScanning = false;
        if(overlay) overlay.classList.add('hidden');
        clearInterval(scanInterval);
        clearBoundingBoxes();
    }
}

// ==========================================
// 7. DRAGGABLE PANEL LOGIC
// ==========================================
let isDragging = false;
let dragStartY, startHeight;

function startDrag(e) {
    isDragging = true;
    const panel = document.getElementById('log-panel');
    dragStartY = e.touches ? e.touches[0].clientY : e.clientY;
    startHeight = panel.getBoundingClientRect().height;
    panel.style.transition = 'none';
    
    document.addEventListener('mousemove', onDrag);
    document.addEventListener('touchmove', onDrag, { passive: false });
    document.addEventListener('mouseup', stopDrag);
    document.addEventListener('touchend', stopDrag);
}

function onDrag(e) {
    if (!isDragging) return;
    const panel = document.getElementById('log-panel');
    const currentY = e.touches ? e.touches[0].clientY : e.clientY;
    const deltaY = dragStartY - currentY;
    const newHeight = startHeight + deltaY;
    const heightPercentage = (newHeight / document.body.clientHeight) * 100;
    
    if (heightPercentage > 10 && heightPercentage < 85) {
        panel.style.height = `${heightPercentage}%`;
    }
}

function stopDrag() {
    isDragging = false;
    const panel = document.getElementById('log-panel');
    panel.style.transition = 'height 0.3s ease-out';
    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('touchmove', onDrag);
    document.removeEventListener('mouseup', stopDrag);
    document.removeEventListener('touchend', stopDrag);
}

// ==========================================
// 8. FIXED MOBILE SWIPE GESTURES
// ==========================================
let swipeStartX = 0;
let swipeEndX = 0;

document.addEventListener('touchstart', e => {
    // IMPORTANT: Using clientX relative to window, NOT screenX
    swipeStartX = e.changedTouches[0].clientX;
}, { passive: true });

document.addEventListener('touchend', e => {
    swipeEndX = e.changedTouches[0].clientX;
    handleSwipe();
}, { passive: true });

function handleSwipe() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    const distance = swipeEndX - swipeStartX;
    const isMobile = window.innerWidth < 768;

    if (!sidebar || !isMobile) return;

    // SWIPE RIGHT (Open) - Must start from left edge (0-75px)
    if (distance > 50 && swipeStartX < 75) {
        sidebar.classList.remove('-translate-x-full'); 
        if(overlay) overlay.classList.remove('hidden');
    }

    // SWIPE LEFT (Close)
    if (distance < -50) {
        sidebar.classList.add('-translate-x-full');
        if(overlay) overlay.classList.add('hidden');
    }
}