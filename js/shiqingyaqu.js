(function() {
    // ============ 常量与配置 ============
    const RESOURCE_DIR = '/resources/xiangqi';
    const BOARD_TEXTURE_PATH = `${RESOURCE_DIR}/board.jpg`;
    const PIECES_FONT_PATH = `${RESOURCE_DIR}/pieces.ttf`;
    const FONT_FAMILY = 'XiangQiPieces';

    // 棋盘几何参数
    const COLS = 9;
    const ROWS = 10;
    const CELL_SIZE = 65;
    const MARGIN_X = 45;
    const MARGIN_Y = 45;
    const PIECE_RADIUS = 29;
    const LINE_WIDTH = 1.8;
    const BORDER_LINE_WIDTH = 2.5;

    const CANVAS_WIDTH = MARGIN_X * 2 + (COLS - 1) * CELL_SIZE;
    const CANVAS_HEIGHT = MARGIN_Y * 2 + (ROWS - 1) * CELL_SIZE;

    const DEFAULT_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w';

    const PIECE_CHARS_RED = {
        'K': '帥', 'A': '仕', 'B': '相', 'N': '馬', 'R': '車', 'C': '炮', 'P': '兵'
    };
    const PIECE_CHARS_BLACK = {
        'k': '將', 'a': '士', 'b': '象', 'n': '馬', 'r': '車', 'c': '砲', 'p': '卒'
    };

    const CANNON_MARK_POSITIONS = [
        { col: 1, row: 2 }, { col: 7, row: 2 },
        { col: 1, row: 7 }, { col: 7, row: 7 }
    ];
    const PAWN_MARK_POSITIONS = [
        { col: 0, row: 3 }, { col: 2, row: 3 }, { col: 4, row: 3 }, { col: 6, row: 3 }, { col: 8, row: 3 },
        { col: 0, row: 6 }, { col: 2, row: 6 }, { col: 4, row: 6 }, { col: 6, row: 6 }, { col: 8, row: 6 }
    ];

    // 编辑模式下每种棋子的最大数量（按红黑双方分别计算）
    const PIECE_MAX_COUNTS = { K: 1, A: 2, B: 2, N: 2, R: 2, C: 2, P: 5 };
    const PIECE_TYPE_ORDER = ['K', 'A', 'B', 'N', 'R', 'C', 'P'];

    // 士、相/象在棋盘上所有可能出现的位置（用 "列,行" 表示）
    const RED_ADVISOR_SQUARES = new Set(['3,9', '5,9', '4,8', '3,7', '5,7']);
    const BLACK_ADVISOR_SQUARES = new Set(['3,0', '5,0', '4,1', '3,2', '5,2']);
    const RED_ELEPHANT_SQUARES = new Set(['2,9', '6,9', '0,7', '4,7', '8,7', '2,5', '6,5']);
    const BLACK_ELEPHANT_SQUARES = new Set(['2,0', '6,0', '0,2', '4,2', '8,2', '2,4', '6,4']);

    // ============ DOM 元素 ============
    const canvas = document.getElementById('boardCanvas');
    const ctx = canvas.getContext('2d');
    const gameIdInput = document.getElementById('gameIdInput');
    const gameSelectTrigger = document.getElementById('gameSelectTrigger');
    const gameSelectLabel = document.getElementById('gameSelectLabel');
    const gameSelectMenu = document.getElementById('gameSelectMenu');
    const movesListEl = document.getElementById('movesList');
    const editPieceMenu = document.getElementById('editPieceMenu');
    const editModeIndicator = document.getElementById('editModeIndicator');

    // ============ 状态 ============
    let boardTexture = null;
    let fontLoaded = false;
    let currentFen = DEFAULT_FEN;
    let boardState = [];
    let resourcesReady = false;
    let allGames = [];
    let gamesLoaded = false;
    let moveTreeRoot = null;        // 变招树根节点
    let currentPath = [];           // 当前显示的路径（节点数组）
    let initialBoardState = null;   // 初始棋盘状态副本
    let currentStepIndex = 0;
    let selectedPos = null;     // 当前选中的棋子坐标 { col, row } 或 null
    let initialTurn = 'red';
    let currentTurn = 'red';    // 当前轮到哪一方走棋 'red' 或 'black'
    let lastMove = null;   // 记录最近一次走棋的 move 对象 { fromCol, fromRow, toCol, toRow }
    let undoStack = [];   // 存储自由走棋前的快照 { boardState, currentFen, currentTurn, currentStepIndex, lastMove }
    let editMode = false;   // 是否处于编辑模式
    let editMenuTarget = null;  // 棋子选择菜单对应的空位 { col, row }

    // ============ 坐标转换 ============
    function colToX(col) { return MARGIN_X + col * CELL_SIZE; }
    function rowToY(row) { return MARGIN_Y + row * CELL_SIZE; }
    function xToCol(x) { return Math.round((x - MARGIN_X) / CELL_SIZE); }
    function yToRow(y) { return Math.round((y - MARGIN_Y) / CELL_SIZE); }

    // ============ 资源加载 ============
    function loadImage(src) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error(`无法加载图片: ${src}`));
            img.src = src;
        });
    }

    function loadFont(src) {
        return new Promise((resolve, reject) => {
            const fontFace = new FontFace(FONT_FAMILY, `url("${src}")`);
            fontFace.load().then((loadedFont) => {
                document.fonts.add(loadedFont);
                resolve(loadedFont);
            }).catch((err) => {
                console.warn('字体加载失败，使用系统字体:', err);
                resolve(null);
            });
        });
    }

    async function initResources() {
        try {
            const [textureResult, fontResult] = await Promise.allSettled([
                loadImage(BOARD_TEXTURE_PATH),
                loadFont(PIECES_FONT_PATH)
            ]);

            if (textureResult.status === 'fulfilled') {
                boardTexture = textureResult.value;
            } else {
                console.warn('棋盘纹理加载失败，使用纯色背景:', textureResult.reason);
                boardTexture = null;
            }

            if (fontResult.status === 'fulfilled' && fontResult.value !== null) {
                fontLoaded = true;
            } else {
                fontLoaded = false;
                console.warn('棋子字体不可用，使用系统字体');
            }

            resourcesReady = true;
            parseFen(currentFen);
            drawBoard();
        } catch (err) {
            console.error('资源加载错误:', err);
            resourcesReady = true;
            parseFen(currentFen);
            drawBoard();
        }
    }

    async function loadGameData() {
        try {
            const response = await fetch(`${RESOURCE_DIR}/shiqingyaqu.json`);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            allGames = await response.json();
            gamesLoaded = true;
            populateGameSelect();
            // 默认加载第一个局面
            if (allGames.length > 0) {
                switchToGame(allGames[0].id);
            }
        } catch (err) {
            console.error('加载 shiqingyaqu.json 失败:', err);
            gameSelectLabel.textContent = '加载失败';
            // 降级：保留原有的前10个选项（无则忽略）
        }
    }

    function parseMovesString(movesStr) {
        const moves = [];
        if (!movesStr || movesStr.length % 4 !== 0) {
            console.warn('Moves字符串长度错误:', movesStr);
            return moves;
        }
        for (let i = 0; i < movesStr.length; i += 4) {
            const fromCol = parseInt(movesStr[i], 10);
            const fromRow = parseInt(movesStr[i+1], 10);
            const toCol = parseInt(movesStr[i+2], 10);
            const toRow = parseInt(movesStr[i+3], 10);
            moves.push({ fromCol, fromRow, toCol, toRow });
        }
        return moves;
    }

    function populateGameSelect() {
        gameSelectMenu.innerHTML = ''; // 清空
        allGames.forEach(game => {
            const option = document.createElement('div');
            option.className = 'game-select-option';
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', 'false');
            option.tabIndex = -1;
            option.dataset.id = game.id;
            option.textContent = `${String(game.id).padStart(3, '0')} - ${game.name}`;
            gameSelectMenu.appendChild(option);
        });
        closeGameSelectMenu();
        if (allGames.length > 0) {
            updateGameSelectDisplay(allGames[0].id);
        } else {
            gameSelectLabel.textContent = '暂无局面';
        }
    }

    // ============ 局面下拉框 ============
    function updateGameSelectDisplay(id) {
        const numId = parseInt(id, 10);
        let selectedEl = null;
        gameSelectMenu.querySelectorAll('.game-select-option').forEach(option => {
            const selected = parseInt(option.dataset.id, 10) === numId;
            option.setAttribute('aria-selected', selected ? 'true' : 'false');
            if (selected) selectedEl = option;
        });
        gameSelectLabel.textContent = selectedEl ? selectedEl.textContent : '';
    }

    function openGameSelectMenu() {
        if (!gameSelectMenu.children.length) return;
        gameSelectMenu.hidden = false;
        gameSelectTrigger.setAttribute('aria-expanded', 'true');
        const selected = gameSelectMenu.querySelector('.game-select-option[aria-selected="true"]') ||
            gameSelectMenu.firstElementChild;
        if (selected) {
            selected.focus({ preventScroll: true });
            selected.scrollIntoView({ block: 'nearest' });
        }
    }

    function closeGameSelectMenu() {
        gameSelectMenu.hidden = true;
        gameSelectTrigger.setAttribute('aria-expanded', 'false');
    }

    // ============ FEN 解析 ============
    function parseFen(fen) {
        // 拆分出棋盘部分和可能存在的走棋方
        const parts = fen.trim().split(/\s+/);
        const boardPart = parts[0];
        const turnPart = parts[1]; // 'w' 或 'b'，可选

        const rows = boardPart.split('/');
        if (rows.length !== ROWS) {
            console.warn(`FEN行数不正确: ${rows.length}，应为${ROWS}，使用默认FEN`);
            fen = DEFAULT_FEN;
            rows = DEFAULT_FEN.split(/\s+/)[0].split('/');
        }

        // 更新走棋方
        if (turnPart === 'w') {
            currentTurn = 'red';
        } else if (turnPart === 'b') {
            currentTurn = 'black';
        } else {
            // 默认红方
            currentTurn = 'red';
        }

        currentFen = fen;
        boardState = [];
        for (let r = 0; r < ROWS; r++) {
            const rowStr = rows[r];
            const row = [];
            let col = 0;
            for (let i = 0; i < rowStr.length; i++) {
                const ch = rowStr[i];
                if (/\d/.test(ch)) {
                    const emptyCount = parseInt(ch, 10);
                    for (let j = 0; j < emptyCount; j++) {
                        row.push(null);
                        col++;
                    }
                } else {
                    row.push(ch);
                    col++;
                }
            }
            while (row.length < COLS) row.push(null);
            if (row.length > COLS) row.length = COLS;
            boardState.push(row);
        }
    }

    // 克隆棋盘状态
    function cloneBoardState(state) {
        return state.map(row => row.slice());
    }

    // 在棋盘状态上应用一步走法（返回新状态）
    function applyMoveToState(state, move) {
        const newState = cloneBoardState(state);
        const piece = newState[move.fromRow][move.fromCol];
        if (!piece) {
            console.warn('起始位置无棋子', move);
            return newState;
        }
        newState[move.toRow][move.toCol] = piece;
        newState[move.fromRow][move.fromCol] = null;
        return newState;
    }

    // 将棋盘状态转换为 FEN 字符串（用于同步 currentFen）
    function boardStateToFen(state) {
        let fenRows = [];
        for (let r = 0; r < ROWS; r++) {
            let emptyCount = 0;
            let rowStr = '';
            for (let c = 0; c < COLS; c++) {
                const piece = state[r][c];
                if (piece) {
                    if (emptyCount > 0) {
                        rowStr += emptyCount;
                        emptyCount = 0;
                    }
                    rowStr += piece;
                } else {
                    emptyCount++;
                }
            }
            if (emptyCount > 0) rowStr += emptyCount;
            fenRows.push(rowStr);
        }
        return fenRows.join('/');
    }

    function applyCurrentStepToBoard() {
        if (!initialBoardState || !currentPath.length) return;
        let state = cloneBoardState(initialBoardState);
        for (let i = 1; i <= currentStepIndex; i++) {
            state = applyMoveToState(state, currentPath[i].move);
        }
        boardState = state;
        currentFen = boardStateToFen(state);
        if (resourcesReady) drawBoard();
    }

    // 根据路径数组更新棋盘显示
    function applyPathToBoard(path) {
        if (!initialBoardState) return;
        let state = cloneBoardState(initialBoardState);
        for (let i = 1; i < path.length; i++) {
            state = applyMoveToState(state, path[i].move);
        }
        boardState = state;
        currentFen = boardStateToFen(state);
        if (resourcesReady) drawBoard();
    }

    // 获取某节点对应的棋盘状态（从初始局面沿父链走到该节点）
    function getBoardStateAtNode(node) {
        if (!initialBoardState) return null;
        let state = cloneBoardState(initialBoardState);
        let moves = [];
        let cur = node;
        while (cur && cur.move) {
            moves.unshift(cur.move);
            cur = cur.parent;
        }
        for (const move of moves) {
            state = applyMoveToState(state, move);
        }
        return state;
    }

    // ============ 编辑模式 ============
    function countPiecesOnBoard(pieceCode) {
        let count = 0;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (boardState[r][c] === pieceCode) count++;
            }
        }
        return count;
    }

    // 判断某种棋子是否允许放在指定交叉点
    function isLegalPlacementSquare(pieceCode, col, row) {
        const type = pieceCode.toUpperCase();
        const isRed = isRedPiece(pieceCode);
        const inPalace = col >= 3 && col <= 5 &&
            (isRed ? (row >= 7 && row <= 9) : (row >= 0 && row <= 2));
        const squareKey = `${col},${row}`;

        if (type === 'K') return inPalace;      // 将帅只能在九宫内
        if (type === 'A') {                     // 士只能在九宫内的五个斜线点
            return (isRed ? RED_ADVISOR_SQUARES : BLACK_ADVISOR_SQUARES).has(squareKey);
        }
        if (type === 'B') {                     // 相/象只能在己方的七个固定点
            return (isRed ? RED_ELEPHANT_SQUARES : BLACK_ELEPHANT_SQUARES).has(squareKey);
        }
        if (type === 'P') {                     // 兵/卒在己方时只能是初始位置或前进一步的位置
            if (isRed) {
                if (row > 6) return false;      // 红兵不能退到己方后三线
                if (row <= 4) return true;      // 过河后可以在对方半场任意位置
                return col % 2 === 0;           // 己方时只能是初始列（偶数列）
            } else {
                if (row < 3) return false;      // 黑卒不能退到己方后三线
                if (row >= 5) return true;      // 过河后可以在对方半场任意位置
                return col % 2 === 0;           // 己方时只能是初始列（偶数列）
            }
        }
        return true;
    }

    // 获取某个空位当前可以放置的全部棋子代码（包含颜色）
    function getEditablePieceCodes(col, row) {
        const result = [];
        [true, false].forEach(isRed => {
            PIECE_TYPE_ORDER.forEach(type => {
                const code = isRed ? type : type.toLowerCase();
                if (countPiecesOnBoard(code) >= PIECE_MAX_COUNTS[type]) return;
                if (!isLegalPlacementSquare(code, col, row)) return;
                result.push(code);
            });
        });
        return result;
    }

    function updateEditModeUI() {
        if (editModeIndicator) editModeIndicator.hidden = !editMode;
        const container = canvas.parentElement;
        if (container) container.classList.toggle('edit-mode', editMode);
    }

    function enterEditMode() {
        if (editMode) return;
        editMode = true;
        selectedPos = null;
        closeEditPieceMenu();
        closeGameSelectMenu();
        if (document.activeElement && document.activeElement.closest &&
            document.activeElement.closest('.select-wrapper')) {
            document.activeElement.blur();
        }

        // 编辑期间不再显示棋谱，也不允许回退到棋谱状态
        moveTreeRoot = null;
        currentPath = [];
        currentStepIndex = -1;
        lastMove = null;
        undoStack.length = 0;

        updateEditModeUI();
        renderMovesList();
        renderVariations();
        if (resourcesReady) drawBoard();
    }

    function exitEditMode() {
        if (!editMode) return;
        editMode = false;
        selectedPos = null;
        closeEditPieceMenu();
        // 退出后以当前盘面作为新的起点，Backspace 只能撤回到这里
        undoStack.length = 0;
        initialBoardState = cloneBoardState(boardState);
        initialTurn = currentTurn;
        currentStepIndex = -1;
        lastMove = null;
        currentFen = boardStateToFen(boardState);

        updateEditModeUI();
        renderMovesList();
        renderVariations();
        if (resourcesReady) drawBoard();
    }

    function toggleEditMode() {
        if (editMode) {
            exitEditMode();
        } else {
            enterEditMode();
        }
    }

    function deleteSelectedEditPiece() {
        if (!editMode || !selectedPos) return;
        const piece = boardState[selectedPos.row][selectedPos.col];
        if (!piece || piece.toUpperCase() === 'K') return;   // 将帅不允许删除

        boardState[selectedPos.row][selectedPos.col] = null;
        selectedPos = null;
        closeEditPieceMenu();
        currentFen = boardStateToFen(boardState);
        if (resourcesReady) drawBoard();
    }

    function createEditPieceButton(code, isRed) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `edit-piece-option ${isRed ? 'red' : 'black'}`;
        button.dataset.code = code;
        button.textContent = getPieceChar(code);
        button.title = `${isRed ? '红方' : '黑方'}${getPieceChar(code)}`;
        button.setAttribute('aria-label', button.title);
        return button;
    }

    function positionEditPieceMenu(col, row) {
        if (!editPieceMenu) return;
        const container = canvas.parentElement;
        if (!container) return;

        const canvasRect = canvas.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const scale = canvasRect.width / canvas.width;
        const centerX = canvasRect.left - containerRect.left + colToX(col) * scale;
        const centerY = canvasRect.top - containerRect.top + rowToY(row) * scale;
        const menuWidth = editPieceMenu.offsetWidth;
        const menuHeight = editPieceMenu.offsetHeight;
        const gap = 8;
        const edgePadding = 4;

        let left = centerX - menuWidth / 2;
        left = Math.max(edgePadding, Math.min(left, containerRect.width - menuWidth - edgePadding));

        let top = centerY + PIECE_RADIUS * scale + gap;
        if (top + menuHeight > containerRect.height - edgePadding) {
            const above = centerY - PIECE_RADIUS * scale - gap - menuHeight;
            if (above >= edgePadding) top = above;
        }
        top = Math.max(edgePadding, Math.min(top, containerRect.height - menuHeight - edgePadding));

        editPieceMenu.style.left = `${left}px`;
        editPieceMenu.style.top = `${top}px`;
    }

    function openEditPieceMenu(col, row) {
        if (!editPieceMenu || !editMode) return;
        editMenuTarget = { col, row };
        const codes = getEditablePieceCodes(col, row);
        editPieceMenu.innerHTML = '';

        if (!codes.length) {
            const empty = document.createElement('div');
            empty.className = 'edit-piece-empty';
            empty.textContent = '此位置没有可放置的棋子';
            editPieceMenu.appendChild(empty);
        } else {
            [{ isRed: true, title: '红方' }, { isRed: false, title: '黑方' }].forEach(groupInfo => {
                const groupCodes = codes.filter(code => isRedPiece(code) === groupInfo.isRed);
                if (!groupCodes.length) return;

                const group = document.createElement('div');
                group.className = 'edit-piece-group';
                const title = document.createElement('div');
                title.className = 'edit-piece-group-title';
                title.textContent = groupInfo.title;
                group.appendChild(title);

                const options = document.createElement('div');
                options.className = 'edit-piece-options';
                groupCodes.forEach(code => {
                    options.appendChild(createEditPieceButton(code, groupInfo.isRed));
                });
                group.appendChild(options);
                editPieceMenu.appendChild(group);
            });
        }

        editPieceMenu.hidden = false;
        positionEditPieceMenu(col, row);
        if (resourcesReady) drawBoard();
    }

    function closeEditPieceMenu() {
        if (!editPieceMenu) return;
        const hadTarget = editMenuTarget !== null;
        editPieceMenu.hidden = true;
        editPieceMenu.innerHTML = '';
        editMenuTarget = null;
        // 移除空位上的编辑目标标记
        if (hadTarget && resourcesReady) drawBoard();
    }

    function placePieceFromEditMenu(code) {
        if (!editMode || !editMenuTarget) return;
        const { col, row } = editMenuTarget;
        if (boardState[row][col]) return;
        // 菜单打开期间盘面理论上不会变化，这里再校验一次避免出现非法棋子
        if (!getEditablePieceCodes(col, row).includes(code)) return;

        boardState[row][col] = code;
        selectedPos = null;
        currentFen = boardStateToFen(boardState);
        closeEditPieceMenu();
        if (resourcesReady) drawBoard();
    }

    function handleEditModeBoardClick(col, row) {
        closeEditPieceMenu();
        const clickedPiece = boardState[row][col];

        if (selectedPos) {
            // 点击已选中的棋子：取消选中
            if (selectedPos.col === col && selectedPos.row === row) {
                selectedPos = null;
                drawBoard();
                return;
            }

            // 点击空位：编辑模式下只要该棋子能出现在目标位置就移动过去
            if (!clickedPiece) {
                const fromCol = selectedPos.col;
                const fromRow = selectedPos.row;
                const piece = boardState[fromRow][fromCol];
                if (piece && isLegalPlacementSquare(piece, col, row)) {
                    boardState = applyMoveToState(boardState, {
                        fromCol, fromRow, toCol: col, toRow: row
                    });
                    currentFen = boardStateToFen(boardState);
                    selectedPos = null;
                    drawBoard();
                }
                return;
            }

            // 点击另一枚棋子：切换选中
            selectedPos = { col, row };
            drawBoard();
            return;
        }

        if (clickedPiece) {
            selectedPos = { col, row };
            drawBoard();
            return;
        }

        // 空位且未选中棋子：弹出可放置的棋子菜单
        openEditPieceMenu(col, row);
    }

    function getPieceChar(pieceCode) {
        if (!pieceCode) return null;
        if (pieceCode === pieceCode.toUpperCase()) return PIECE_CHARS_RED[pieceCode] || pieceCode;
        return PIECE_CHARS_BLACK[pieceCode] || pieceCode;
    }

    function isRedPiece(pieceCode) {
        return pieceCode === pieceCode.toUpperCase();
    }

    // 判断走法是否符合基本规则（不考虑将军、将帅对脸等）
    function isValidMove(state, fromCol, fromRow, toCol, toRow) {
        if (fromCol === toCol && fromRow === toRow) return false;
        const piece = state[fromRow][fromCol];
        if (!piece) return false;
        const isRed = piece === piece.toUpperCase();
        const target = state[toRow][toCol];
        if (target && isRedPiece(target) === isRed) return false; // 不能吃己方棋子

        const type = piece.toUpperCase();
        const dr = toRow - fromRow;
        const dc = toCol - fromCol;
        const absDr = Math.abs(dr);
        const absDc = Math.abs(dc);

        switch (type) {
            case 'K': { // 将帅：九宫内走一步直线
                if (Math.abs(dr) + Math.abs(dc) !== 1) return false;
                const palaceTop = isRed ? 7 : 0;
                const palaceBottom = isRed ? 9 : 2;
                const palaceLeft = 3;
                const palaceRight = 5;
                return toRow >= palaceTop && toRow <= palaceBottom &&
                    toCol >= palaceLeft && toCol <= palaceRight;
            }
            case 'A': { // 士：九宫内斜走一步
                if (absDr !== 1 || absDc !== 1) return false;
                const palaceTop = isRed ? 7 : 0;
                const palaceBottom = isRed ? 9 : 2;
                const palaceLeft = 3;
                const palaceRight = 5;
                return toRow >= palaceTop && toRow <= palaceBottom &&
                    toCol >= palaceLeft && toCol <= palaceRight;
            }
            case 'B': { // 相/象：田字走，不能过河，塞象眼
                if (absDr !== 2 || absDc !== 2) return false;
                // 不能过河
                if (isRed && toRow < 5) return false;
                if (!isRed && toRow > 4) return false;
                const eyeRow = (fromRow + toRow) / 2;
                const eyeCol = (fromCol + toCol) / 2;
                if (state[eyeRow][eyeCol]) return false; // 塞象眼
                return true;
            }
            case 'N': { // 马：日字走，蹩马腿
                if (!((absDr === 2 && absDc === 1) || (absDr === 1 && absDc === 2))) return false;
                let blockRow, blockCol;
                if (absDr === 2) {
                    blockRow = fromRow + (dr / 2);
                    blockCol = fromCol;
                } else {
                    blockRow = fromRow;
                    blockCol = fromCol + (dc / 2);
                }
                return !state[blockRow][blockCol];
            }
            case 'R': { // 车：直线行走，中间无阻挡
                if (dr !== 0 && dc !== 0) return false;
                if (dr === 0) {
                    const minC = Math.min(fromCol, toCol);
                    const maxC = Math.max(fromCol, toCol);
                    for (let c = minC + 1; c < maxC; c++) {
                        if (state[fromRow][c]) return false;
                    }
                } else {
                    const minR = Math.min(fromRow, toRow);
                    const maxR = Math.max(fromRow, toRow);
                    for (let r = minR + 1; r < maxR; r++) {
                        if (state[r][fromCol]) return false;
                    }
                }
                return true;
            }
            case 'C': { // 炮：直线行走，吃子需隔一个棋子，不吃子不能有棋子
                if (dr !== 0 && dc !== 0) return false;
                let count = 0;
                if (dr === 0) {
                    const minC = Math.min(fromCol, toCol);
                    const maxC = Math.max(fromCol, toCol);
                    for (let c = minC + 1; c < maxC; c++) {
                        if (state[fromRow][c]) count++;
                    }
                } else {
                    const minR = Math.min(fromRow, toRow);
                    const maxR = Math.max(fromRow, toRow);
                    for (let r = minR + 1; r < maxR; r++) {
                        if (state[r][fromCol]) count++;
                    }
                }
                if (target) return count === 1;   // 吃子必须恰好隔一个
                return count === 0;               // 不吃子不能有阻挡
            }
            case 'P': { // 兵/卒
                if (isRed) {
                    // 红方兵：未过河（row >= 5）只能向前（row 减小），过河后可向前或横走
                    if (fromRow >= 5) {
                        if (dc !== 0) return false;       // 未过河不能横走
                        return dr === -1;
                    } else {
                        // 过河后：可以向前一步或横走一步，不能后退
                        if (dr === 1) return false;       // 不能后退
                        if (dr === -1 && dc === 0) return true;
                        if (dr === 0 && Math.abs(dc) === 1) return true;
                        return false;
                    }
                } else {
                    // 黑方卒：未过河（row <= 4）只能向前（row 增大），过河后可向前或横走
                    if (fromRow <= 4) {
                        if (dc !== 0) return false;
                        return dr === 1;
                    } else {
                        if (dr === -1) return false;      // 不能后退
                        if (dr === 1 && dc === 0) return true;
                        if (dr === 0 && Math.abs(dc) === 1) return true;
                        return false;
                    }
                }
            }
            default:
                return false;
        }
    }

    // 根据步数获取该步应由哪一方走棋
    function getTurnForStep(step) {
        if (step <= 0) return initialTurn;
        return (step % 2 === 1) ? initialTurn : (initialTurn === 'red' ? 'black' : 'red');
    }

    // 沿当前谱着路径前进到下一着（停在最后一着）
    function advanceToNextMove() {
        if (currentStepIndex < 0 || !currentPath.length) return false;
        const nextIndex = currentStepIndex + 1;
        if (nextIndex >= currentPath.length) return false;
        const nextNode = currentPath[nextIndex];
        if (!nextNode) return false;

        currentStepIndex = nextIndex;
        selectedPos = null;
        lastMove = nextNode.move;
        currentTurn = getTurnForStep(currentStepIndex + 1);
        undoStack.length = 0;
        applyCurrentStepToBoard();
        renderMovesList();
        renderVariations();
        return true;
    }

    // 没有自由走棋可撤销时，沿当前谱着路径退回上一着（可以一直退到开始位置）
    function stepBackToPreviousMove() {
        if (currentStepIndex <= 0 || currentStepIndex >= currentPath.length) return false;
        currentStepIndex -= 1;
        selectedPos = null;
        const node = currentPath[currentStepIndex];
        lastMove = node && node.move ? node.move : null;
        currentTurn = getTurnForStep(currentStepIndex + 1);
        applyCurrentStepToBoard();
        renderMovesList();
        renderVariations();
        return true;
    }

    function moveToNotation(stateBeforeMove, move, isRedTurn) {
        const pieceChar = stateBeforeMove[move.fromRow][move.fromCol];
        if (!pieceChar) return '?';
        const isRed = pieceChar === pieceChar.toUpperCase();
        const pieceType = pieceChar.toUpperCase();

        const pieceNamesRed = { 'K': '帅', 'A': '仕', 'B': '相', 'N': '马', 'R': '车', 'C': '炮', 'P': '兵' };
        const pieceNamesBlack = { 'K': '将', 'A': '士', 'B': '象', 'N': '马', 'R': '车', 'C': '砲', 'P': '卒' };
        const pieceName = isRed ? pieceNamesRed[pieceType] : pieceNamesBlack[pieceType];

        const fromLineNum = isRed ? (9 - move.fromCol) : (move.fromCol + 1);
        const toLineNum = isRed ? (9 - move.toCol) : (move.toCol + 1);
        const numToChinese = ['零','一','二','三','四','五','六','七','八','九'];
        const fromLineStr = isRed ? numToChinese[fromLineNum] : String(fromLineNum);
        const toLineStr = isRed ? numToChinese[toLineNum] : String(toLineNum);

        // 公共动作与目标数字计算
        let action = '';
        let numStr = '';

        if (move.fromCol === move.toCol) {
            // 直线进退
            let isForward;
            if (isRed) {
                isForward = move.toRow < move.fromRow;
            } else {
                isForward = move.toRow > move.fromRow;
            }
            action = isForward ? '进' : '退';
            if (['R','C','K','P'].includes(pieceType)) {
                const steps = Math.abs(move.toRow - move.fromRow);
                numStr = isRed ? numToChinese[steps] : String(steps);
            } else {
                numStr = toLineStr; // 马、相、士
            }
        } else if (move.fromRow === move.toRow) {
            action = '平';
            numStr = toLineStr;
        } else {
            // 斜走（马、相、士）
            let isForward;
            if (isRed) {
                isForward = move.toRow < move.fromRow;
            } else {
                isForward = move.toRow > move.fromRow;
            }
            action = isForward ? '进' : '退';
            numStr = toLineStr;
        }

        // 兵/卒特殊处理
        if (pieceType === 'P') {
            return getPawnNotation(stateBeforeMove, move, isRed, pieceName, fromLineStr, toLineStr, action, numStr, numToChinese);
        }

        // 其他棋子：只有车、马、炮需要同列同种棋子前缀（士象不需要）
        let prefix = '';
        if (['R', 'N', 'C'].includes(pieceType)) {
            const samePieces = [];
            for (let r = 0; r < ROWS; r++) {
                if (r === move.fromRow) continue;
                const p = stateBeforeMove[r][move.fromCol];
                if (p && p.toUpperCase() === pieceType && (p === p.toUpperCase()) === isRed) {
                    samePieces.push({ row: r });
                }
            }
            if (samePieces.length > 0) {
                // 车马炮最多两个，只分前后
                const total = samePieces.length + 1;
                const sortedRows = [move.fromRow, ...samePieces.map(p => p.row)].sort((a,b) => {
                    return isRed ? (a - b) : (b - a);
                });
                const rank = sortedRows.indexOf(move.fromRow) + 1;
                if (total === 2) {
                    prefix = rank === 1 ? '前' : '后';
                }
                // 理论上不会出现 total > 2，忽略
            }
        }

        let notation;
        if (prefix) {
            notation = prefix + pieceName + action + numStr;
        } else {
            notation = pieceName + fromLineStr + action + numStr;
        }
        return notation;
    }

    // 兵/卒记谱辅助函数
    function getPawnNotation(stateBeforeMove, move, isRed, pieceName, fromLineStr, toLineStr, action, numStr, numToChinese) {
        // 收集所有同方兵/卒位置
        const pawnPositions = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const p = stateBeforeMove[r][c];
                if (p && p.toUpperCase() === 'P' && (p === p.toUpperCase()) === isRed) {
                    pawnPositions.push({ row: r, col: c });
                }
            }
        }

        // 统计每列的兵/卒数量
        const colCounts = {};
        pawnPositions.forEach(pos => {
            colCounts[pos.col] = (colCounts[pos.col] || 0) + 1;
        });

        // 判断是否出现多列叠兵（至少两列各有至少两个兵/卒）
        const multiColumnStacked = Object.values(colCounts).filter(count => count >= 2).length >= 2;

        // 当前列兵/卒数量
        const currentColCount = colCounts[move.fromCol] || 0;

        // 多列叠兵且当前列也有多个兵/卒 → 省略棋子名称
        if (multiColumnStacked && currentColCount >= 2) {
            const rowsInCol = pawnPositions.filter(p => p.col === move.fromCol).map(p => p.row);
            rowsInCol.sort((a, b) => isRed ? (a - b) : (b - a));
            const rank = rowsInCol.indexOf(move.fromRow) + 1;
            const prefix = getPawnPrefix(rank, currentColCount, numToChinese);
            return `${prefix}${fromLineStr}${action}${numStr}`;
        }

        // 单列叠兵（非多列叠兵，但当前列有多个）
        if (currentColCount >= 2) {
            const rowsInCol = pawnPositions.filter(p => p.col === move.fromCol).map(p => p.row);
            rowsInCol.sort((a, b) => isRed ? (a - b) : (b - a));
            const rank = rowsInCol.indexOf(move.fromRow) + 1;
            const prefix = getPawnPrefix(rank, currentColCount, numToChinese);
            return `${prefix}${pieceName}${action}${numStr}`;
        }

        // 无叠兵，正常记谱
        return `${pieceName}${fromLineStr}${action}${numStr}`;
    }

    // 兵/卒前缀生成（前、中、后、二、三、四……）
    function getPawnPrefix(rank, total, numToChinese) {
        if (total === 2) {
            return rank === 1 ? '前' : '后';
        } else if (total === 3) {
            return rank === 1 ? '前' : (rank === 2 ? '中' : '后');
        } else if (total >= 4) {
            if (rank === 1) return '前';
            return numToChinese[rank]; // rank=2 → 二，rank=3 → 三，以此类推
        }
        return '';
    }

    /**
     * 在指定交叉点绘制四角矩形标记
     * @param {number} col - 列
     * @param {number} row - 行
     * @param {string} color - 线条颜色
     * @param {number} [cornerLen=12] - 角线长度
     * @param {number} [lineWidth=3.5] - 线宽
     * @param {string} [shadowColor] - 阴影颜色（可选）
     */
    function drawCornerMarker(col, row, color, cornerLen = 12, lineWidth = 3.5, shadowColor = null) {
        const x = colToX(col);
        const y = rowToY(row);
        const halfSize = PIECE_RADIUS;
        const left = x - halfSize;
        const right = x + halfSize;
        const top = y - halfSize;
        const bottom = y + halfSize;

        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        if (shadowColor) {
            ctx.shadowColor = shadowColor;
            ctx.shadowBlur = 6;
        }

        ctx.beginPath();
        // 左上角
        ctx.moveTo(left, top + cornerLen);
        ctx.lineTo(left, top);
        ctx.lineTo(left + cornerLen, top);
        // 右上角
        ctx.moveTo(right - cornerLen, top);
        ctx.lineTo(right, top);
        ctx.lineTo(right, top + cornerLen);
        // 右下角
        ctx.moveTo(right, bottom - cornerLen);
        ctx.lineTo(right, bottom);
        ctx.lineTo(right - cornerLen, bottom);
        // 左下角
        ctx.moveTo(left + cornerLen, bottom);
        ctx.lineTo(left, bottom);
        ctx.lineTo(left, bottom - cornerLen);
        ctx.stroke();
        ctx.restore();
    }

    // ============ 棋盘绘制 ============
    function drawBoard() {
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        if (boardTexture) {
            ctx.drawImage(boardTexture, 0, 0, w, h);
        } else {
            const bgGradient = ctx.createLinearGradient(0, 0, w, h);
            bgGradient.addColorStop(0, '#d4b896');
            bgGradient.addColorStop(0.5, '#c8aa82');
            bgGradient.addColorStop(1, '#d4b896');
            ctx.fillStyle = bgGradient;
            ctx.fillRect(0, 0, w, h);
        }

        const lineColor = '#3d2b1a';
        const markColor = '#3d2b1a';
        const leftX = colToX(0);
        const rightX = colToX(COLS - 1);
        const topY = rowToY(0);
        const bottomY = rowToY(ROWS - 1);
        const riverTopY = rowToY(4);
        const riverBottomY = rowToY(5);

        // 外边框
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = BORDER_LINE_WIDTH;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeRect(leftX, topY, rightX - leftX, bottomY - topY);

        // 横线
        ctx.lineWidth = LINE_WIDTH;
        for (let r = 0; r < ROWS; r++) {
            const y = rowToY(r);
            ctx.beginPath();
            ctx.moveTo(leftX, y);
            ctx.lineTo(rightX, y);
            ctx.stroke();
        }

        // 竖线
        for (let c = 0; c < COLS; c++) {
            const x = colToX(c);
            if (c === 0 || c === COLS - 1) {
                ctx.beginPath();
                ctx.moveTo(x, topY);
                ctx.lineTo(x, bottomY);
                ctx.stroke();
            } else {
                ctx.beginPath();
                ctx.moveTo(x, topY);
                ctx.lineTo(x, riverTopY);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(x, riverBottomY);
                ctx.lineTo(x, bottomY);
                ctx.stroke();
            }
        }

        // 九宫格斜线
        ctx.lineWidth = LINE_WIDTH;
        ctx.beginPath();
        ctx.moveTo(colToX(3), rowToY(0));
        ctx.lineTo(colToX(5), rowToY(2));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(colToX(5), rowToY(0));
        ctx.lineTo(colToX(3), rowToY(2));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(colToX(3), rowToY(7));
        ctx.lineTo(colToX(5), rowToY(9));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(colToX(5), rowToY(7));
        ctx.lineTo(colToX(3), rowToY(9));
        ctx.stroke();

        // 兵/炮位置标记
        ctx.strokeStyle = markColor;
        ctx.lineWidth = 1.5;

        function drawPositionMark(col, row) {
            const cx = colToX(col);
            const cy = rowToY(row);
            const markOffset = 5;   // 偏移量保持不变
            const markLength = 10;   // 线长加长

            // 判断四个方向是否超出棋盘边界，仅绘制棋盘内的部分
            const drawTL = col > 0 && row > 0;                 // 左上：左侧和上方都有空间
            const drawTR = col < COLS - 1 && row > 0;          // 右上：右侧和上方有空间
            const drawBL = col > 0 && row < ROWS - 1;          // 左下：左侧和下方有空间
            const drawBR = col < COLS - 1 && row < ROWS - 1;   // 右下：右侧和下方有空间

            // 左上方向
            if (drawTL) {
                ctx.beginPath();
                ctx.moveTo(cx - markOffset - markLength, cy - markOffset);
                ctx.lineTo(cx - markOffset, cy - markOffset);
                ctx.lineTo(cx - markOffset, cy - markOffset - markLength);
                ctx.stroke();
            }
            // 右上方向
            if (drawTR) {
                ctx.beginPath();
                ctx.moveTo(cx + markOffset + markLength, cy - markOffset);
                ctx.lineTo(cx + markOffset, cy - markOffset);
                ctx.lineTo(cx + markOffset, cy - markOffset - markLength);
                ctx.stroke();
            }
            // 左下方向
            if (drawBL) {
                ctx.beginPath();
                ctx.moveTo(cx - markOffset - markLength, cy + markOffset);
                ctx.lineTo(cx - markOffset, cy + markOffset);
                ctx.lineTo(cx - markOffset, cy + markOffset + markLength);
                ctx.stroke();
            }
            // 右下方向
            if (drawBR) {
                ctx.beginPath();
                ctx.moveTo(cx + markOffset + markLength, cy + markOffset);
                ctx.lineTo(cx + markOffset, cy + markOffset);
                ctx.lineTo(cx + markOffset, cy + markOffset + markLength);
                ctx.stroke();
            }
        }

        for (const pos of CANNON_MARK_POSITIONS) drawPositionMark(pos.col, pos.row);
        for (const pos of PAWN_MARK_POSITIONS) drawPositionMark(pos.col, pos.row);

        // ========== 绘制走棋标记（红色四角矩形）==========
        if (lastMove) {
            // 起始位置标记
            drawCornerMarker(
                lastMove.fromCol, lastMove.fromRow,
                '#E74C3C',                      // 红色
                14,                              // 角线长度稍长
                4.0,                             // 线宽略粗
                'rgba(231, 76, 60, 0.7)'        // 红色阴影
            );
            // 终止位置标记
            drawCornerMarker(
                lastMove.toCol, lastMove.toRow,
                '#E74C3C',
                14,
                4.0,
                'rgba(231, 76, 60, 0.7)'
            );
        }

        // ========== 绘制选中标记（蓝色四角矩形）==========
        if (selectedPos) {
            drawCornerMarker(
                selectedPos.col, selectedPos.row,
                '#4A90D9',                      // 蓝色
                12,                              // 原角线长度
                3.5,                             // 原线宽
                'rgba(74, 144, 217, 0.7)'       // 原阴影
            );
        }

        // ========== 绘制编辑模式下待放置棋子的空位标记（绿色四角矩形）==========
        if (editMode && editMenuTarget) {
            drawCornerMarker(
                editMenuTarget.col, editMenuTarget.row,
                '#2ECC71',                      // 绿色
                14,
                4.0,
                'rgba(46, 204, 113, 0.7)'
            );
        }

        // 棋子
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const pieceCode = boardState[r][c];
                if (pieceCode) drawPiece(c, r, pieceCode);
            }
        }
    }

    function drawPiece(col, row, pieceCode) {
        const x = colToX(col);
        const y = rowToY(row);
        const isRed = isRedPiece(pieceCode);
        const char = getPieceChar(pieceCode);
        if (!char) return;

        const radius = PIECE_RADIUS;
        const centerX = x;
        const centerY = y;

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetX = 2;
        ctx.shadowOffsetY = 3;

        const gradient = ctx.createRadialGradient(
            centerX - radius * 0.3, centerY - radius * 0.35, radius * 0.1,
            centerX, centerY, radius
        );
        if (isRed) {
            gradient.addColorStop(0, '#ffffff');
            gradient.addColorStop(0.6, '#f5f0e8');
            gradient.addColorStop(0.85, '#e8e0d0');
            gradient.addColorStop(1, '#d8cfc0');
        } else {
            gradient.addColorStop(0, '#3a3a3a');
            gradient.addColorStop(0.55, '#2a2a2a');
            gradient.addColorStop(0.85, '#1a1a1a');
            gradient.addColorStop(1, '#0d0d0d');
        }
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

        const strokeColor = isRed ? '#c0392b' : '#e8e8e8';
        const strokeWidth = 2.2;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = strokeWidth;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius * 0.86 - strokeWidth * 0.6, 0, Math.PI * 2);
        ctx.stroke();

        const innerStrokeColor = isRed ? 'rgba(192, 57, 43, 0.35)' : 'rgba(232, 232, 232, 0.3)';
        ctx.strokeStyle = innerStrokeColor;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius * 0.86 - strokeWidth * 1.8, 0, Math.PI * 2);
        ctx.stroke();

        const textColor = isRed ? '#c0392b' : '#f0f0f0';
        const fontSize = Math.round(radius * 1.2);
        const fontFamily = fontLoaded ? `'${FONT_FAMILY}', 'STKaiti', 'KaiTi', 'SimSun', serif` :
            `'STKaiti', 'KaiTi', 'SimSun', 'Noto Serif SC', serif`;

        ctx.fillStyle = textColor;
        ctx.font = `${fontSize}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.save();
        if (!isRed) {
            ctx.shadowColor = 'rgba(0,0,0,0.5)';
            ctx.shadowBlur = 2;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 1;
        }
        ctx.fillText(char, centerX, centerY - 1);
        ctx.restore();

        ctx.restore();
    }

    function buildMoveTree(game) {
        const root = {
            move: null,
            parent: null,
            children: [],
            step: 0,
            labelIndex: -1,
            nodeId: 'root'
        };
        const labelNodes = {};

        game.labels.forEach((labelInfo, labelIdx) => {
            const parentLabel = labelInfo[0];
            const branchStep = labelInfo[1];
            const moves = parseMovesString(game.moves[labelIdx]);

            let branchPoint = null;
            if (parentLabel === labelIdx) {
                branchPoint = root;
            } else if (labelNodes[parentLabel]) {
                const parentChain = labelNodes[parentLabel];
                const targetStep = branchStep - 1; // 分叉点应位于第 branchStep-1 步的节点

                branchPoint = parentChain.find(node => node.step === targetStep);

                if (!branchPoint) {
                    if (targetStep < parentChain[0].step) {
                        branchPoint = parentChain[0];
                    } else {
                        branchPoint = parentChain[parentChain.length - 1];
                    }
                    console.warn(`未找到 step=${targetStep} 的节点，使用最近节点 step=${branchPoint.step}`);
                }
            } else {
                console.warn(`未找到父label ${parentLabel}，使用根节点`);
                branchPoint = root;
            }

            let currentNode = branchPoint;
            const newChain = [currentNode];
            moves.forEach((move, moveIdx) => {
                const newNode = {
                    move: move,
                    parent: currentNode,
                    children: [],
                    step: currentNode.step + 1,
                    labelIndex: labelIdx,
                    nodeId: `${labelIdx}-${moveIdx}`
                };
                currentNode.children.push(newNode);
                currentNode = newNode;
                newChain.push(newNode);
            });
            labelNodes[labelIdx] = newChain;
        });

        return root;
    }

    function renderMovesList() {
        movesListEl.innerHTML = '';
        if (!moveTreeRoot || !currentPath || currentPath.length <= 1) {
            movesListEl.innerHTML = '<div class="moves-placeholder">暂无着法</div>';
            return;
        }

        // 添加“棋局开始”选项
        const startItem = document.createElement('div');
        startItem.className = 'move-item start-item';
        if (currentStepIndex === 0) startItem.classList.add('active');
        startItem.textContent = ' (๑•̀ㅂ•́)و✧ 开始';
        startItem.addEventListener('click', () => {
            currentStepIndex = 0;
            currentTurn = 'red';
            selectedPos = null;
            lastMove = null;
            undoStack.length = 0;   // 点击“开始”清空撤销栈
            applyCurrentStepToBoard();
            renderMovesList();
            renderVariations();
        });
        movesListEl.appendChild(startItem);

        // 按回合分组显示着法
        // 步数从 1 开始（根节点为 0）
        const moveNodes = currentPath.slice(1); // 排除根节点
        const rounds = [];
        let i = 0;
        while (i < moveNodes.length) {
            const node = moveNodes[i];
            const step = node.step;
            if (getTurnForStep(step) === 'red') { // 红方步（奇数）
                rounds.push({ red: node, black: (i+1 < moveNodes.length && moveNodes[i+1].step === step+1) ? moveNodes[i+1] : null });
                i += (rounds[rounds.length-1].black ? 2 : 1);
            } else { // 黑方步（偶数，说明黑方先手）
                rounds.push({ red: null, black: node });
                i += 1;
            }
        }

        rounds.forEach((round, roundIdx) => {
            const roundDiv = document.createElement('div');
            roundDiv.className = 'move-round';

            // 红方着法
            const redSpan = document.createElement('span');
            redSpan.className = 'move-cell red-move';
            if (round.red) {
                const notation = moveToNotation(
                    getBoardStateAtNode(currentPath[round.red.step - 1]),
                    round.red.move,
                    true
                );
                redSpan.textContent = notation;
                if (round.red.parent && round.red.parent.children.length > 1) {
                    // const varMark = document.createElement('span');
                    // varMark.className = 'variation-mark';
                    // varMark.textContent = '变';
                    // redSpan.appendChild(varMark);
                    redSpan.classList.add('has-variation');
                }
                if (currentStepIndex >= 0 && currentStepIndex === round.red.step) redSpan.classList.add('active');
                redSpan.addEventListener('click', () => {
                    currentStepIndex = round.red.step;
                    currentTurn = getTurnForStep(currentStepIndex + 1);
                    selectedPos = null;  // 清除选中状态
                    lastMove = round.red.move; 
                    undoStack.length = 0;   // 点击主线红方着法清空撤销栈
                    applyCurrentStepToBoard();
                    renderMovesList();
                    renderVariations();
                });
            } else {
                redSpan.classList.add('empty');
                redSpan.innerHTML = '&nbsp;';
            }

            // 黑方着法
            const blackSpan = document.createElement('span');
            blackSpan.className = 'move-cell black-move';
            if (round.black) {
                const notation = moveToNotation(
                    getBoardStateAtNode(currentPath[round.black.step - 1]),
                    round.black.move,
                    false
                );
                blackSpan.textContent = notation;
                if (round.black.parent && round.black.parent.children.length > 1) {
                    // const varMark = document.createElement('span');
                    // varMark.className = 'variation-mark';
                    // varMark.textContent = '变';
                    // blackSpan.appendChild(varMark);
                    blackSpan.classList.add('has-variation');
                }
                if (currentStepIndex >= 0 && currentStepIndex === round.black.step) blackSpan.classList.add('active');
                blackSpan.addEventListener('click', () => {
                    currentStepIndex = round.black.step;
                    currentTurn = getTurnForStep(currentStepIndex + 1);
                    selectedPos = null;
                    lastMove = round.black.move;
                    undoStack.length = 0;   // 点击主线黑方着法清空撤销栈
                    applyCurrentStepToBoard();
                    renderMovesList();
                    renderVariations();
                });
            } else {
                blackSpan.classList.add('empty');
                blackSpan.innerHTML = '&nbsp;';
            }

            roundDiv.appendChild(redSpan);
            roundDiv.appendChild(blackSpan);
            movesListEl.appendChild(roundDiv);
        });
    }

    function renderVariations() {
        const variationListEl = document.getElementById('variationList');
        if (!variationListEl) return;

        if (!currentPath.length || currentStepIndex < 0 || currentStepIndex >= currentPath.length) {
            variationListEl.innerHTML = '<div class="moves-placeholder">无变着</div>';
            return;
        }

        variationListEl.innerHTML = '';

        if (!currentPath.length || currentStepIndex >= currentPath.length) {
            variationListEl.innerHTML = '<div class="moves-placeholder">无变着</div>';
            return;
        }

        const currentNode = currentPath[currentStepIndex];
        // 只有当当前节点的父节点拥有多个子节点时（即当前节点是分支的第一个着法），才显示变着选项
        if (!currentNode.parent || currentNode.parent.children.length <= 1) {
            variationListEl.innerHTML = '<div class="moves-placeholder">无变着</div>';
            return;
        }

        const branchNode = currentNode.parent;
        const children = branchNode.children;

        // 确定当前路径中 branchNode 的下一个节点（用于高亮当前分支）
        const branchChildInPath = (branchNode.step + 1 < currentPath.length)
            ? currentPath[branchNode.step + 1]
            : null;

        children.forEach(child => {
            const isCurrent = (branchChildInPath === child);
            const stateBeforeMove = getBoardStateAtNode(branchNode);
            const isRedTurn = getTurnForStep(child.step) === 'red';
            const notation = moveToNotation(stateBeforeMove, child.move, isRedTurn);

            const varItem = document.createElement('div');
            varItem.className = 'move-item variation-item';
            if (isCurrent) varItem.classList.add('active');
            varItem.textContent = notation;
            varItem.addEventListener('click', () => {
                // 构建新路径：从根到 branchNode，然后选择 child，并沿第一个子节点走到末端
                const newPath = [];
                let pathNode = moveTreeRoot;
                newPath.push(pathNode);

                while (pathNode !== branchNode) {
                    const next = pathNode.children.find(c => currentPath.includes(c));
                    pathNode = next || pathNode.children[0];
                    newPath.push(pathNode);
                }

                newPath.push(child);
                pathNode = child;
                while (pathNode.children.length > 0) {
                    pathNode = pathNode.children[0];
                    newPath.push(pathNode);
                }

                currentPath = newPath;
                currentStepIndex = currentPath.indexOf(child);
                lastMove = child.move;
                undoStack.length = 0;   // 点击变着清空撤销栈
                applyCurrentStepToBoard();
                renderMovesList();
                renderVariations();
            });
            variationListEl.appendChild(varItem);
        });
    }

    function initGame(game) {
        // 重新选择棋局时退出编辑模式，并恢复着法列表与变着
        if (editMode) {
            editMode = false;
            selectedPos = null;
            closeEditPieceMenu();
            updateEditModeUI();
        }
        lastMove = null;
        selectedPos = null;
        undoStack.length = 0;   // 切换棋局时清空撤销栈
        
        currentGame = game;
        parseFen(game.fen);
        initialTurn = currentTurn; // 记录初始走棋方
        initialBoardState = cloneBoardState(boardState);
        moveTreeRoot = buildMoveTree(game);

        // 构建完整主线路径（从根节点沿第一个子节点走到末端）
        currentPath = [moveTreeRoot];
        let node = moveTreeRoot;
        while (node.children.length > 0) {
            node = node.children[0];
            currentPath.push(node);
        }

        // 初始显示初始局面
        currentStepIndex = 0;
        applyCurrentStepToBoard();

        renderMovesList();
        renderVariations();
    }

    // ============ 切换局面 ============
    function switchToGame(id) {
        const numId = parseInt(id, 10);
        if (isNaN(numId) || numId < 1 || numId > 550) {
            console.warn(`无效的局面ID: ${id}`);
            return;
        }
        // 更新输入框
        gameIdInput.value = numId;
        // 更新下拉框显示
        updateGameSelectDisplay(numId);
        closeGameSelectMenu();
        if (gamesLoaded && allGames.length > 0) {
            const game = allGames.find(g => g.id === numId);
            if (game) {
                initGame(game);
            } else {
                console.warn(`未找到ID为 ${numId} 的棋局数据`);
            }
        } else {
            console.log(`JSON 尚未加载，无法设置棋盘，请稍后重试`);
        }
    }

    // ============ 事件绑定 ============
    gameIdInput.addEventListener('change', function() {
        const val = parseInt(this.value, 10);
        if (val >= 1 && val <= 550) {
            switchToGame(val);
        } else {
            this.value = Math.min(550, Math.max(1, val || 1));
            switchToGame(parseInt(this.value, 10));
        }
    });

    gameIdInput.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            this.blur();
            const val = parseInt(this.value, 10);
            if (val >= 1 && val <= 550) switchToGame(val);
        }
    });

    gameSelectTrigger.addEventListener('click', function() {
        if (gameSelectMenu.hidden) {
            openGameSelectMenu();
        } else {
            closeGameSelectMenu();
        }
    });

    gameSelectTrigger.addEventListener('keydown', function(e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (gameSelectMenu.hidden) openGameSelectMenu();
        }
    });

    gameSelectMenu.addEventListener('click', function(e) {
        const optionEl = e.target.closest('.game-select-option');
        if (!optionEl) return;
        switchToGame(parseInt(optionEl.dataset.id, 10));
        gameSelectTrigger.focus();
    });

    gameSelectMenu.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            e.preventDefault();
            closeGameSelectMenu();
            gameSelectTrigger.focus();
            return;
        }
        if (e.key === 'Tab') {
            closeGameSelectMenu();
            return;
        }
        const options = Array.from(gameSelectMenu.querySelectorAll('.game-select-option'));
        if (!options.length) return;
        const currentIndex = options.indexOf(document.activeElement);
        let nextIndex = currentIndex;
        if (e.key === 'ArrowDown') nextIndex = Math.min(options.length - 1, currentIndex + 1);
        else if (e.key === 'ArrowUp') nextIndex = Math.max(0, currentIndex - 1);
        else if (e.key === 'Home') nextIndex = 0;
        else if (e.key === 'End') nextIndex = options.length - 1;
        else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (currentIndex >= 0) {
                switchToGame(parseInt(options[currentIndex].dataset.id, 10));
                gameSelectTrigger.focus();
            }
            return;
        } else {
            return;
        }
        e.preventDefault();
        const next = options[nextIndex];
        if (next) {
            next.focus({ preventScroll: true });
            next.scrollIntoView({ block: 'nearest' });
        }
    });

    document.addEventListener('click', function(e) {
        if (gameSelectMenu.hidden) return;
        if (!e.target.closest('.select-wrapper')) closeGameSelectMenu();
    });

    if (editPieceMenu) {
        editPieceMenu.addEventListener('click', function(e) {
            if (!editMode) return;
            const option = e.target.closest('.edit-piece-option');
            if (!option) return;
            placePieceFromEditMenu(option.dataset.code);
        });
    }

    document.addEventListener('click', function(e) {
        if (!editPieceMenu || editPieceMenu.hidden) return;
        // 画布上的点击由画布事件处理（可能需要重新打开菜单）
        if (editPieceMenu.contains(e.target) || canvas.contains(e.target)) return;
        closeEditPieceMenu();
    });

    window.addEventListener('resize', function() {
        if (editPieceMenu && !editPieceMenu.hidden) closeEditPieceMenu();
    });

    canvas.addEventListener('click', function(e) {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const canvasX = (e.clientX - rect.left) * scaleX;
        const canvasY = (e.clientY - rect.top) * scaleY;
        const col = xToCol(canvasX);
        const row = yToRow(canvasY);
        if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return;

        if (editMode) {
            handleEditModeBoardClick(col, row);
            return;
        }

        const clickedPiece = boardState[row][col];

        // 没有选中任何棋子
        if (!selectedPos) {
            if (clickedPiece && isRedPiece(clickedPiece) === (currentTurn === 'red')) {
                selectedPos = { col, row };
                drawBoard();
            }
            return;
        }

        // 已选中棋子，判断点击目标
        const fromCol = selectedPos.col;
        const fromRow = selectedPos.row;
        const selectedPiece = boardState[fromRow][fromCol];

        // 如果点击的是己方另一个棋子，切换选中
        if (clickedPiece && isRedPiece(clickedPiece) === isRedPiece(selectedPiece)) {
            selectedPos = { col, row };
            drawBoard();
            return;
        }

        // 尝试走棋
        if (isValidMove(boardState, fromCol, fromRow, col, row)) {
            // 记录走法信息
            const move = { fromCol, fromRow, toCol: col, toRow: row };
            
            // 尝试匹配当前路径的下一步分支
            let matchedNode = null;
            let currentNode = null;
            if (currentStepIndex >= 0 && currentStepIndex < currentPath.length) {
                currentNode = currentPath[currentStepIndex];
                if (currentNode && currentNode.children.length > 0) {
                    matchedNode = currentNode.children.find(child =>
                        child.move.fromCol === move.fromCol &&
                        child.move.fromRow === move.fromRow &&
                        child.move.toCol === move.toCol &&
                        child.move.toRow === move.toRow
                    );
                }
            }

            // 清除选中状态
            selectedPos = null;
            if (matchedNode) {
                // 匹配到分支：切换路径到该分支，并沿第一个子节点走到底
                const branchNode = currentNode;
                const newPath = [];
                let pathNode = moveTreeRoot;
                newPath.push(pathNode);
                while (pathNode !== branchNode) {
                    const next = pathNode.children.find(c => currentPath.includes(c));
                    pathNode = next || pathNode.children[0];
                    newPath.push(pathNode);
                }
                newPath.push(matchedNode);
                pathNode = matchedNode;
                while (pathNode.children.length > 0) {
                    pathNode = pathNode.children[0];
                    newPath.push(pathNode);
                }
                currentPath = newPath;
                currentStepIndex = matchedNode.step;
                lastMove = move;
                // 谱着：清空撤销栈
                undoStack.length = 0;
                applyCurrentStepToBoard();
                currentTurn = getTurnForStep(matchedNode.step + 1);
            } else {
                // 自由走棋：保存当前状态快照，然后执行走棋
                undoStack.push({
                    boardState: cloneBoardState(boardState),
                    currentFen: currentFen,
                    currentTurn: currentTurn,
                    currentStepIndex: currentStepIndex,
                    lastMove: lastMove ? { ...lastMove } : null
                });

                // 不匹配任何分支：自由走棋，仅更新棋盘
                boardState = applyMoveToState(boardState, move);
                currentFen = boardStateToFen(boardState);
                currentTurn = (currentTurn === 'red') ? 'black' : 'red';
                currentStepIndex = -1;  // 标记为不在记录路径上
                lastMove = move;
                drawBoard();
            }

            renderMovesList();
            renderVariations();
        } else {
            // 无效走法，取消选中
            selectedPos = null;
            drawBoard();
        }
    });

    document.addEventListener('keydown', function(e) {
        // 避免在输入框内触发，保留输入框的退格删除功能
        const activeTag = document.activeElement && document.activeElement.tagName;
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

        // 按 E 键进入/退出编辑模式
        if ((e.key === 'e' || e.key === 'E') && !e.ctrlKey && !e.altKey && !e.metaKey) {
            if (e.repeat) return;
            e.preventDefault();
            toggleEditMode();
            return;
        }

        // 编辑模式下 Delete 删除选中的棋子（将帅除外）
        if (editMode && e.key === 'Delete') {
            e.preventDefault();
            deleteSelectedEditPiece();
            return;
        }

        // 编辑模式下 Esc 关闭棋子选择菜单
        if (editMode && e.key === 'Escape' && editPieceMenu && !editPieceMenu.hidden) {
            e.preventDefault();
            closeEditPieceMenu();
            return;
        }

        // 下拉框获得焦点时不触发棋盘回退
        if (document.activeElement && document.activeElement.closest &&
            document.activeElement.closest('.select-wrapper')) return;

        // 按 Enter 前进到下一着谱着
        if (e.key === 'Enter' && !e.ctrlKey && !e.altKey && !e.metaKey) {
            if (advanceToNextMove()) e.preventDefault();
            return;
        }

        if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey && !e.metaKey) {
            e.preventDefault();   // 防止浏览器后退
            if (undoStack.length > 0) {
                const snapshot = undoStack.pop();
                boardState = snapshot.boardState;
                currentFen = snapshot.currentFen;
                currentTurn = snapshot.currentTurn;
                currentStepIndex = snapshot.currentStepIndex;
                lastMove = snapshot.lastMove;
                selectedPos = null;

                if (resourcesReady) drawBoard();
                renderMovesList();
                renderVariations();
                return;
            }

            // 没有自由走棋可撤销时，继续沿谱着路径退回到开始位置
            stepBackToPreviousMove();
        }
    });

    // ============ 初始化 ============
    function init() {
        canvas.width = CANVAS_WIDTH;
        canvas.height = CANVAS_HEIGHT;
        parseFen(DEFAULT_FEN);
        initResources();
        loadGameData();
    }

    init();

    // 暴露全局接口
    window.xiangqiBoard = {
        setFen: function(fen) {
            parseFen(fen);
            if (resourcesReady) {
                drawBoard();
            }
        },
        getFen: function() { return currentFen; },
        redraw: function() { if (resourcesReady) drawBoard(); },
        getBoardState: function() { return boardState; },
        switchToGame: switchToGame
    };
})();
