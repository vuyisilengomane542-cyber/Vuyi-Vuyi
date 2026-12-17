document.addEventListener("DOMContentLoaded", () => {
    const squares = document.querySelectorAll(".chessboard div");
    let selectedIndex = null;
    let turn = "white"; 

    
    let hasMoved = {};
    let lastMove = null; 

    const whitePieces = ["♔", "♕", "♖", "♗", "♘", "♙"];
    const blackPieces = ["♚", "♛", "♜", "♝", "♞", "♟"];

    function getPieceColor(piece) {
        if (whitePieces.includes(piece)) return "white";
        if (blackPieces.includes(piece)) return "black";
        return null;
    }

    squares.forEach((square, index) => {
        square.addEventListener("click", () => handleSquareClick(index));
    });

    function handleSquareClick(index) {
        const clickedPiece = squares[index].textContent.trim();
        const clickedColor = getPieceColor(clickedPiece);

        
        if (clickedColor === turn) {
            clearHighlights();
            selectedIndex = index;
            squares[index].classList.add("selected");
            return;
        }

       
        if (selectedIndex !== null) {
            if (isValidMoveWithCheckCheck(selectedIndex, index, turn)) {
                executeMove(selectedIndex, index);

                
                turn = turn === "white" ? "black" : "white";
                clearHighlights();
                selectedIndex = null;

               
                const opponentColor = turn;
                if (isKingInCheck(opponentColor)) {
                    if (isCheckmate(opponentColor)) {
                        alert(`Checkmate! ${turn === "white" ? "Black" : "White"} wins!`);
                    } else {
                        alert("Check!");
                    }
                }
            }
        }
    }

    function clearHighlights() {
        squares.forEach(sq => sq.classList.remove("selected"));
    }

    function isPathClear(from, to, boardState = null) {
        const board = boardState || squares;
        const fromRow = Math.floor(from / 8), fromCol = from % 8;
        const toRow = Math.floor(to / 8), toCol = to % 8;

        const rowStep = Math.sign(toRow - fromRow);
        const colStep = Math.sign(toCol - fromCol);

        let currRow = fromRow + rowStep;
        let currCol = fromCol + colStep;

        while (currRow !== toRow || currCol !== toCol) {
            if (board[currRow * 8 + currCol].textContent.trim() !== "") {
                return false;
            }
            currRow += rowStep;
            currCol += colStep;
        }
        return true;
    }

    function isValidMoveRaw(from, to, boardState = null) {
        const board = boardState || squares;
        const piece = board[from].textContent.trim();
        const target = board[to].textContent.trim();
        const color = getPieceColor(piece);
        const targetColor = getPieceColor(target);

        if (color === targetColor) return false;

        const fromRow = Math.floor(from / 8), fromCol = from % 8;
        const toRow = Math.floor(to / 8), toCol = to % 8;
        const rowDiff = toRow - fromRow;
        const colDiff = toCol - fromCol;
        const absRow = Math.abs(rowDiff);
        const absCol = Math.abs(colDiff);

        switch (piece) {
            case "♙": 
                if (colDiff === 0 && target === "") {
                    if (rowDiff === -1) return true;
                    if (fromRow === 6 && rowDiff === -2 && isPathClear(from, to, board)) return true;
                }
                if (absCol === 1 && rowDiff === -1) {
                    if (targetColor === "black") return true;
                    
                    if (target === "" && lastMove && lastMove.piece === "♟" && lastMove.from === 8 + toCol && lastMove.to === 24 + toCol && fromRow === 3) {
                        return true;
                    }
                }
                return false;

            case "♟": 
                if (colDiff === 0 && target === "") {
                    if (rowDiff === 1) return true;
                    if (fromRow === 1 && rowDiff === 2 && isPathClear(from, to, board)) return true;
                }
                if (absCol === 1 && rowDiff === 1) {
                    if (targetColor === "white") return true;
                    
                    if (target === "" && lastMove && lastMove.piece === "♙" && lastMove.from === 48 + toCol && lastMove.to === 32 + toCol && fromRow === 4) {
                        return true;
                    }
                }
                return false;

            case "♖": case "♜":
                return (rowDiff === 0 || colDiff === 0) && isPathClear(from, to, board);

            case "♗": case "♝":
                return (absRow === absCol) && isPathClear(from, to, board);

            case "♕": case "♛":
                return (rowDiff === 0 || colDiff === 0 || absRow === absCol) && isPathClear(from, to, board);

            case "♘": case "♞":
                return (absRow === 2 && absCol === 1) || (absRow === 1 && absCol === 2);

            case "♔": case "♚":
                
                if (absRow <= 1 && absCol <= 1) return true;
               
                if (absRow === 0 && absCol === 2 && !hasMoved[from]) {
                    const rookCol = toCol > fromCol ? 7 : 0;
                    const rookIndex = fromRow * 8 + rookCol;
                    if (!hasMoved[rookIndex] && isPathClear(from, rookIndex, board)) {
                        const passCol = fromCol + Math.sign(colDiff);
                        const passIndex = fromRow * 8 + passCol;
                        const enemyColor = color === "white" ? "black" : "white";
                        // King cannot castle out of, through, or into check
                        if (!isSquareAttacked(from, enemyColor, board) && !isSquareAttacked(passIndex, enemyColor, board)) {
                            return true;
                        }
                    }
                }
                return false;

            default:
                return false;
        }
    }

    function findKing(color, boardState = null) {
        const board = boardState || squares;
        const kingSymbol = color === "white" ? "♔" : "♚";
        for (let i = 0; i < board.length; i++) {
            if (board[i].textContent.trim() === kingSymbol) return i;
        }
        return -1;
    }

    function isSquareAttacked(targetIndex, attackerColor, boardState = null) {
        const board = boardState || squares;
        for (let i = 0; i < board.length; i++) {
            const piece = board[i].textContent.trim();
            if (getPieceColor(piece) === attackerColor) {
                if (isValidMoveRaw(i, targetIndex, board)) return true;
            }
        }
        return false;
    }

    function isKingInCheck(color, boardState = null) {
        const board = boardState || squares;
        const kingIndex = findKing(color, board);
        if (kingIndex === -1) return false;
        const enemyColor = color === "white" ? "black" : "white";
        return isSquareAttacked(kingIndex, enemyColor, board);
    }

    function isValidMoveWithCheckCheck(from, to, color) {
       
        const simulatedBoard = Array.from(squares).map(sq => ({ textContent: sq.textContent }));
        
        if (!isValidMoveRaw(from, to, simulatedBoard)) return false;

        const piece = simulatedBoard[from].textContent.trim();
        const toRow = Math.floor(to / 8), toCol = to % 8;
        const fromCol = from % 8;

       
        simulatedBoard[to].textContent = piece;
        simulatedBoard[from].textContent = "";

        
        if ((piece === "♙" || piece === "♟") && Math.abs(toCol - fromCol) === 1 && simulatedBoard[to].textContent === "") {
            const capturedPawnIndex = fromRow * 8 + toCol;
            simulatedBoard[capturedPawnIndex].textContent = "";
        }

        
        if ((piece === "♔" || piece === "♚") && Math.abs(toCol - fromCol) === 2) {
            const rookFromCol = toCol > fromCol ? 7 : 0;
            const rookToCol = toCol > fromCol ? toCol - 1 : toCol + 1;
            const row = Math.floor(from / 8);
            simulatedBoard[row * 8 + rookToCol].textContent = simulatedBoard[row * 8 + rookFromCol].textContent;
            simulatedBoard[row * 8 + rookFromCol].textContent = "";
        }

        return !isKingInCheck(color, simulatedBoard);
    }

    function executeMove(from, to) {
        const piece = squares[from].textContent.trim();
        const fromRow = Math.floor(from / 8), fromCol = from % 8;
        const toRow = Math.floor(to / 8), toCol = to % 8;

        
        if ((piece === "♙" || piece === "♟") && Math.abs(toCol - fromCol) === 1 && squares[to].textContent.trim() === "") {
            const capturedPawnIndex = fromRow * 8 + toCol;
            squares[capturedPawnIndex].textContent = "";
        }

        
        if ((piece === "♔" || piece === "♚") && Math.abs(toCol - fromCol) === 2) {
            const rookFromCol = toCol > fromCol ? 7 : 0;
            const rookToCol = toCol > fromCol ? toCol - 1 : toCol + 1;
            squares[fromRow * 8 + rookToCol].textContent = squares[fromRow * 8 + rookFromCol].textContent || squares[fromRow * 8 + rookFromCol].textContent; // move rook symbol
            
            squares[fromRow * 8 + rookToCol].textContent = squares[fromRow * 8 + rookFromCol].textContent; 
           
            const rookSymbol = squares[fromRow * 8 + rookFromCol].textContent;
            squares[fromRow * 8 + rookFromCol].textContent = "";
            squares[fromRow * 8 + rookToCol].textContent = rookSymbol;
        }

        
        squares[to].textContent = piece;
        squares[from].textContent = "";

        
        hasMoved[from] = true;
        hasMoved[to] = true;

       
        if (piece === "♙" && toRow === 0) squares[to].textContent = "♕";
        if (piece === "♟" && toRow === 7) squares[to].textContent = "♛";

       
        lastMove = { from, to, piece };
    }

    function isCheckmate(color) {
        if (!isKingInCheck(color)) return false;

        for (let i = 0; i < squares.length; i++) {
            if (getPieceColor(squares[i].textContent.trim()) === color) {
                for (let j = 0; j < squares.length; j++) {
                    if (isValidMoveWithCheckCheck(i, j, color)) {
                        return false; 
                    }
                }
            }
        }
        return true;
    }
});