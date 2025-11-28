import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, addDoc, onSnapshot, collection, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
// import { setLogLevel } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js"; // Optional: Uncomment to debug

// --- Global Variables and Firebase Setup ---

// Access global variables provided by the environment
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : {};
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// setLogLevel('Debug'); // Uncomment to debug

let currentUserId = null;
let booksCollectionRef = null;
let allBooks = []; // Array to hold all book data

// --- Authentication and Initialization ---

async function authenticate() {
    try {
        if (initialAuthToken) {
            await signInWithCustomToken(auth, initialAuthToken);
        } else {
            await signInAnonymously(auth);
        }
    } catch (error) {
        console.error("Firebase Auth Error:", error);
    }
}

// Listener for authentication state changes
onAuthStateChanged(auth, (user) => {
    if (user) {
        currentUserId = user.uid;
        // Define the private collection path for the current user
        booksCollectionRef = collection(db, `artifacts/${appId}/users/${currentUserId}/books`);
        document.getElementById('user-id-display').textContent = `User ID: ${currentUserId}`;
        
        setupRealtimeListener(); // Start listening for data
        renderPage('dashboard'); // Navigate to the dashboard
    } else {
        currentUserId = null;
        console.log("No authenticated user found. Attempting sign in...");
        authenticate();
    }
});


// --- Data Manipulation Functions (CRUD) ---

/**
 * Adds a new book document to Firestore.
 */
async function addBook(title, author, status) {
    if (!currentUserId || !booksCollectionRef) return showMessage('Authentication not ready.', 'red');

    try {
        await addDoc(booksCollectionRef, {
            title: title,
            author: author,
            status: status,
            createdAt: Date.now()
        });
        showMessage('Book added successfully!', 'green');
        document.getElementById('add-book-form').reset();
    } catch (e) {
        console.error("Error adding document: ", e);
        showMessage('Error adding book.', 'red');
    }
}

/**
 * Updates the status of an existing book.
 */
async function updateBookStatus(docId, newStatus) {
    if (!currentUserId || !booksCollectionRef) return;

    try {
        const bookDocRef = doc(booksCollectionRef, docId);
        await updateDoc(bookDocRef, {
            status: newStatus
        });
        showMessage('Book status updated!', 'green');
    } catch (e) {
        console.error("Error updating document: ", e);
        showMessage('Error updating status.', 'red');
    }
}

/**
 * Deletes a book document.
 */
async function deleteBook(docId) {
    if (!currentUserId || !booksCollectionRef) return;

    try {
        const bookDocRef = doc(booksCollectionRef, docId);
        await deleteDoc(bookDocRef);
        showMessage('Book deleted!', 'green');
    } catch (e) {
        console.error("Error deleting document: ", e);
        showMessage('Error deleting book.', 'red');
    }
}


// --- Realtime Data Listener and View Rendering ---

/**
 * Sets up the real-time listener for the books collection.
 */
function setupRealtimeListener() {
    if (!booksCollectionRef) return;

    // Listens for all changes in the collection
    onSnapshot(booksCollectionRef, (snapshot) => {
        // Map the documents to a local array
        allBooks = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

        // Re-render both data-dependent views
        renderBookList(allBooks);
        renderDashboard(allBooks);

    }, (error) => {
        console.error("Firestore snapshot error:", error);
        showMessage('Failed to load real-time data.', 'red');
    });
}

/**
 * Renders the Book List page content (My Books).
 */
function renderBookList(books) {
    const listContainer = document.getElementById('books-list-container');
    if (!listContainer) return;

    listContainer.innerHTML = ''; 

    if (books.length === 0) {
        listContainer.innerHTML = '<p class="text-gray-500 text-center py-8">No books added yet. Go to "Add Book" to start tracking!</p>';
        return;
    }

    books.sort((a, b) => b.createdAt - a.createdAt); // Newest first

    books.forEach(book => {
        const statusColor = book.status === 'Completed' ? 'bg-green-100 text-green-700' :
                           book.status === 'Reading' ? 'bg-blue-100 text-blue-700' :
                           'bg-yellow-100 text-yellow-700';

        const bookElement = document.createElement('div');
        bookElement.className = 'card flex justify-between items-center mb-4';
        bookElement.innerHTML = `
            <div class="flex-grow">
                <h3 class="text-xl font-semibold text-gray-800">${book.title}</h3>
                <p class="text-sm text-gray-500">by ${book.author}</p>
                <span class="inline-block px-3 py-1 text-xs rounded-full mt-2 ${statusColor}">
                    ${book.status}
                </span>
            </div>
            <div class="flex space-x-2 items-center">
                <!-- Status Update Dropdown -->
                <select
                    data-doc-id="${book.id}"
                    class="p-2 border border-gray-300 rounded-lg text-sm focus:ring-indigo-500 focus:border-indigo-500"
                    onchange="window.app.handleStatusChange(this)"
                >
                    <option value="" disabled>Change Status</option>
                    <option value="To Read" ${book.status === 'To Read' ? 'selected' : ''}>To Read</option>
                    <option value="Reading" ${book.status === 'Reading' ? 'selected' : ''}>Reading</option>
                    <option value="Completed" ${book.status === 'Completed' ? 'selected' : ''}>Completed</option>
                </select>
                <!-- Delete Button -->
                <button
                    data-doc-id="${book.id}"
                    onclick="window.app.handleDelete(this.dataset.docId)"
                    class="p-2 text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition"
                    aria-label="Delete book"
                >
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                </button>
            </div>
        `;
        listContainer.appendChild(bookElement);
    });
}

/**
 * Renders the Dashboard page content.
 */
function renderDashboard(books) {
    const total = books.length;
    const completed = books.filter(b => b.status === 'Completed').length;
    const reading = books.filter(b => b.status === 'Reading').length;
    const toRead = books.filter(b => b.status === 'To Read').length;
    const percentageComplete = total > 0 ? ((completed / total) * 100).toFixed(0) : 0;

    const dashboardContainer = document.getElementById('dashboard-content');
    if (!dashboardContainer) return;

    dashboardContainer.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div class="card bg-indigo-50 text-indigo-800 text-center">
                <p class="text-6xl font-extrabold">${total}</p>
                <p class="text-lg mt-2">Total Books Tracked</p>
            </div>
            <div class="card bg-green-50 text-green-800 text-center">
                <p class="text-6xl font-extrabold">${completed}</p>
                <p class="text-lg mt-2">Books Completed</p>
            </div>
            <div class="card bg-yellow-50 text-yellow-800 text-center">
                <p class="text-6xl font-extrabold">${reading}</p>
                <p class="text-lg mt-2">Currently Reading</p>
            </div>
        </div>

        <div class="mt-10 card">
            <h3 class="text-2xl font-semibold text-gray-800 mb-4">Reading Progress</h3>
            <div class="flex justify-between mb-2">
                <span class="text-sm font-medium text-gray-700">Completion: ${percentageComplete}%</span>
                <span class="text-sm font-medium text-gray-700">${completed} / ${total} books</span>
            </div>
            <!-- Progress Bar -->
            <div class="w-full bg-gray-200 rounded-full h-3">
                <div class="bg-indigo-600 h-3 rounded-full transition-all duration-500" style="width: ${percentageComplete}%"></div>
            </div>
        </div>

        <div class="mt-10 card">
            <h3 class="text-2xl font-semibold text-gray-800 mb-4">Status Breakdown</h3>
            <ul class="space-y-3">
                <li class="flex justify-between p-3 bg-green-50 rounded-lg">
                    <span>Completed:</span>
                    <span class="font-bold">${completed}</span>
                </li>
                <li class="flex justify-between p-3 bg-blue-50 rounded-lg">
                    <span>Reading:</span>
                    <span class="font-bold">${reading}</span>
                </li>
                <li class="flex justify-between p-3 bg-yellow-50 rounded-lg">
                    <span>To Read:</span>
                    <span class="font-bold">${toRead}</span>
                </li>
            </ul>
        </div>
    `;
}

// --- UI/Navigation Logic ---

/**
 * Handles page navigation by showing/hiding view sections.
 */
function renderPage(pageId) {
    const pages = document.querySelectorAll('.page');
    pages.forEach(page => {
        page.classList.add('hidden');
    });

    const activePage = document.getElementById(pageId);
    if (activePage) {
        activePage.classList.remove('hidden');
        // Trigger render functions explicitly when navigating to data views
        if (pageId === 'my-books') {
            renderBookList(allBooks);
        } else if (pageId === 'dashboard') {
            renderDashboard(allBooks);
        }
    }
}

/**
 * Handles the form submission for adding a new book.
 */
function handleAddBookSubmit(event) {
    event.preventDefault();
    const form = event.target;
    const title = form.title.value.trim();
    const author = form.author.value.trim();
    const status = form.status.value;

    if (title && author && status) {
        addBook(title, author, status);
    } else {
        showMessage('Please fill out all fields.', 'red');
    }
}

/**
 * Handles status change from the dropdown select element.
 */
function handleStatusChange(selectElement) {
    const docId = selectElement.dataset.docId;
    const newStatus = selectElement.value;
    if (docId && newStatus) {
        updateBookStatus(docId, newStatus);
    }
}

/**
 * Shows the modal for confirming book deletion.
 */
function handleDelete(docId) {
     const customConfirm = document.getElementById('custom-modal');
     const confirmBtn = document.getElementById('modal-confirm-btn');
     const cancelBtn = document.getElementById('modal-cancel-btn');

     // Show the modal
     customConfirm.classList.remove('hidden');

     // Set up confirm action
     confirmBtn.onclick = () => {
        deleteBook(docId);
        customConfirm.classList.add('hidden');
     };

     // Set up cancel action
     cancelBtn.onclick = () => {
        customConfirm.classList.add('hidden');
     };
}

/**
 * Displays a temporary notification message.
 */
function showMessage(message, color) {
    const msgBox = document.getElementById('message-box');
    msgBox.textContent = message;
    msgBox.className = `fixed top-4 right-4 z-50 p-4 rounded-lg text-white shadow-xl transition-opacity duration-300 ${color === 'green' ? 'bg-green-600' : 'bg-red-600'}`;
    msgBox.classList.remove('opacity-0');
    msgBox.classList.add('opacity-100');

    setTimeout(() => {
        msgBox.classList.remove('opacity-100');
        msgBox.classList.add('opacity-0');
    }, 3000);
}


// --- Initialization and Global Exposure ---

// Expose necessary functions globally so HTML elements can call them using onclick/onchange
window.app = {
    renderPage,
    handleAddBookSubmit,
    handleStatusChange,
    handleDelete
};

// Start initialization when the window loads
window.onload = () => {
    // The authentication process begins here, triggered by onAuthStateChanged listener
    // that runs automatically. We only need to attach the form listener now.
    const form = document.getElementById('add-book-form');
    if (form) {
        form.addEventListener('submit', window.app.handleAddBookSubmit);
    }
};

/*
// This helper function is included from the general instructions but not used in this app.
function pcmToWav(pcm16, sampleRate = 24000) {
    // ... pcmToWav implementation ...
}
*/