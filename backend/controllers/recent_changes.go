package controllers

import (
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
)

type recentChange struct {
	EntryID   uint      `json:"entry_id"`
	ArticleID uint      `json:"article_id"`
	Title     string    `json:"title"`
	EditorID  uint      `json:"editor_id"`
	Username  string    `json:"username"`
	Kind      string    `json:"kind"`
	CreatedAt time.Time `json:"created_at"`
	Status    string    `json:"status"`
}

func (h *DBS) GetRecentChanges(c *gin.Context) {
	h.getRecentChanges(c, false)
}

func (h *DBS) GetAdminRecentChanges(c *gin.Context) {
	h.getRecentChanges(c, true)
}

func (h *DBS) getRecentChanges(c *gin.Context, includePending bool) {
	page, err := strconv.ParseUint(c.DefaultQuery("page", "1"), 10, 32)
	if err != nil || page == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nieprawidlowy numer strony"})
		return
	}

	const pageSize = 50
	changes := []recentChange{}

	// Utworzenia pochodza z artykulow, a edycje z zapisanych wersji.
	// Pierwsza wersja jest kopia poczatkowa, wiec nie liczymy jej jako edycji.
	// Tytul jest aktualny, aby publicznie nie pokazywac tytulow dawnych szkicow.
	err = h.DB.Raw(`
		SELECT * FROM (
			SELECT articles.id AS entry_id, articles.id AS article_id,
				articles.title, articles.author_id AS editor_id,
				COALESCE(users.username, '') AS username,
				'created' AS kind, articles.created_at, articles.status
			FROM articles
			LEFT JOIN users ON users.id = articles.author_id
			WHERE (? OR articles.status = 'published')
			UNION ALL
			SELECT versions.id AS entry_id, versions.article_id,
				articles.title, versions.editor_id,
				COALESCE(users.username, '') AS username,
				'updated' AS kind, versions.created_at, articles.status
			FROM article_versions AS versions
			JOIN articles ON articles.id = versions.article_id
			LEFT JOIN users ON users.id = versions.editor_id
			WHERE (? OR articles.status = 'published')
				AND versions.id > (
					SELECT MIN(initial.id) FROM article_versions AS initial
					WHERE initial.article_id = versions.article_id
				)
		) AS changes
		ORDER BY created_at DESC, entry_id DESC, kind ASC
		LIMIT ? OFFSET ?
	`, includePending, includePending, pageSize+1, (page-1)*pageSize).
		Scan(&changes).Error
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Nie udalo sie pobrac ostatnich zmian"})
		return
	}

	hasMore := len(changes) > pageSize
	if hasMore {
		changes = changes[:pageSize]
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{"changes": changes, "page": page, "has_more": hasMore})
}
