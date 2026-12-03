package controllers

import (
	"errors"
	"net/http"

	"wikipedia/backend/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Zapisuje pelna kopie tresci w tej samej transakcji co artykul.
func saveArticleVersion(tx *gorm.DB, article models.Article, editorID uint) error {
	version := models.ArticleVersion{
		ArticleID: article.ID,
		Title:     article.Title,
		Content:   article.Content,
		Category:  article.Category,
		EditorID:  editorID,
	}
	return tx.Create(&version).Error
}

// Historie moze przegladac autor artykulu lub administrator.
func (h *DBS) GetArticleVersions(c *gin.Context) {
	id, ok := getArticleID(c)
	if !ok {
		return
	}

	var article models.Article
	err := h.DB.Preload("Images").First(&article, id).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "Artykul nie istnieje"})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Blad bazy danych"})
		return
	}

	if uint64(article.AuthorID) != c.GetUint64("userID") {
		var user models.User
		err := h.DB.Select("id", "is_admin").
			First(&user, c.GetUint64("userID")).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Uzytkownik nie istnieje"})
			return
		}
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Blad bazy danych"})
			return
		}
		if !user.IsAdmin {
			c.JSON(http.StatusForbidden, gin.H{"error": "Brak dostepu do historii"})
			return
		}
	}

	var versions []struct {
		models.ArticleVersion
		Username string `json:"username"`
	}

	err = h.DB.Model(&models.ArticleVersion{}).
		Select("article_versions.*, users.username").
		Joins("LEFT JOIN users ON users.id = article_versions.editor_id").
		Where("article_versions.article_id = ?", article.ID).
		Order("article_versions.id DESC").
		Find(&versions).Error
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Nie udalo sie pobrac historii"})
		return
	}

	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{"versions": versions, "images": article.Images})
}
