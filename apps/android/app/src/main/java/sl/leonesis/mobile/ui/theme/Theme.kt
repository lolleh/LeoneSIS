package sl.leonesis.mobile.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val LeoneSisColorScheme = lightColorScheme(
    primary = Color(0xFF0F766E),      // mint/teal accent
    secondary = Color(0xFFF59E0B),    // mango accent
    tertiary = Color(0xFFF5F5DC),     // beige accent
    background = Color(0xFFF0FDFA),
    surface = Color(0xFFFFFFFF),
)

@Composable
fun LeoneSISTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LeoneSisColorScheme,
        content = content
    )
}
