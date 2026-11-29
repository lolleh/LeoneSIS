package sl.leonesis.mobile.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val LeoneSisColorScheme = lightColorScheme(
    primary = Color(0xFF0050C8),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFDBE8FF),
    secondary = Color(0xFF30A838),
    onSecondary = Color(0xFFFFFFFF),
    secondaryContainer = Color(0xFFECF9EF),
    tertiary = Color(0xFF002B7D),
    background = Color(0xFFF4F7FC),
    surface = Color(0xFFFFFFFF),
    surfaceVariant = Color(0xFFEEF4FF),
)

@Composable
fun LeoneSISTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LeoneSisColorScheme,
        content = content
    )
}
